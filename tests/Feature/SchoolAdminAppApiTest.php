<?php

use App\Enums\ProductStatus;
use App\Models\Delivery;
use App\Models\Product;
use App\Models\ProductOption;
use App\Models\ProductVariant;
use App\Models\User;
use App\Notifications\PurchaseOrderReminder;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-11-23 10:00', 'Asia/Manila'));
    $this->admin = User::factory()->schoolAdmin()->create(['name' => 'Liza Garcia', 'password' => 'Demo@2026!']);
    $this->specialist = User::factory()->specialist()->create(['name' => 'Carlo Mendoza']);
});

test('the School Admin signs in on the phone and sees the eStore orders, sales and locked accounts', function () {
    $token = $this->postJson(route('api.v1.auth.login'), ['email' => $this->admin->email, 'password' => 'Demo@2026!', 'device_name' => 'Phone'])
        ->assertOk()
        ->assertJsonPath('user.role', 'school_admin')
        ->json('token');
    $this->withToken($token)->getJson(route('api.v1.auth.me'))->assertOk()->assertJsonPath('user.name', 'Liza Garcia');

    orderWith(['UTMP02-03' => 10], ['order_number' => '30650', 'date_ordered' => '2026-10-01']);
    orderWith(['UTMS02-03' => 5], ['order_number' => '30722', 'date_ordered' => '2026-11-20']);

    // It opens on Partially Received, like the website; Awaiting Delivery holds these two.
    $this->withToken($token)->getJson(route('api.v1.admin.overview'))->assertOk()->assertJsonPath('deliveries.tab', 'ongoing');
    $this->withToken($token)->getJson(route('api.v1.admin.overview', ['tab' => 'coming']))->assertOk()
        ->assertJsonPath('deliveries.tab', 'coming')
        ->assertJsonPath('deliveries.counts.coming', 2)
        ->assertJsonPath('deliveries.counts.coming_late', 1)
        ->assertJsonPath('deliveries.orders.data.0.order_number', '30650')
        ->assertJsonPath('deliveries.orders.data.0.is_late', true)
        ->assertJsonPath('deliveries.orders.data.0.can_remind', true)
        ->assertJsonPath('sales.period', 'month')
        ->assertJsonPath('locked_accounts', []);

    // A search by Order #, and a wrong tab is refused with the reason.
    $this->withToken($token)->getJson(route('api.v1.admin.overview', ['tab' => 'coming', 'search' => '722']))->assertJsonPath('deliveries.orders.total', 1);
    $this->withToken($token)->getJson(route('api.v1.admin.overview', ['tab' => 'xyz']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['tab' => 'Choose Awaiting Delivery, Partially Received or Completed.']);
});

test('the School Admin\'s phone Dashboard shows the website dashboard figures and finds an order by its exact Order #', function () {
    $late = orderWith(['UTMP02-03' => 10], ['order_number' => '30650', 'date_ordered' => '2026-10-01']);
    orderWith(['UTMS02-03' => 5], ['order_number' => '30722', 'date_ordered' => '2026-11-20']);
    Sanctum::actingAs($this->admin);

    $this->getJson(route('api.v1.admin.dashboard'))->assertOk()
        ->assertJsonPath('deliveries.awaiting', 2)
        ->assertJsonPath('deliveries.delayed', 1)
        ->assertJsonPath('deliveries.orders.0.order_number', '30650')
        ->assertJsonPath('deliveries.orders.0.is_late', true)
        ->assertJsonPath('deliveries.orders.1.is_late', false)
        ->assertJsonStructure(['reorder' => ['out_of_stock', 'low', 'products'], 'back_orders' => ['pieces', 'buyers', 'items'], 'collections' => ['today', 'month', 'school_year']])
        ->assertJsonPath('locked_accounts', []);

    $this->getJson(route('api.v1.admin.purchase-orders.find', ['number' => '#30650']))->assertOk()->assertJsonPath('id', $late->id);
    // Part of an Order # is not enough.
    $this->getJson(route('api.v1.admin.purchase-orders.find', ['number' => '722']))
        ->assertNotFound()
        ->assertJsonPath('message', 'No order matches #722.');
});

test('the School Admin opens an order and reminds the Specialist about a late one, once a week', function () {
    Notification::fake();
    $late = orderWith(['UTMP02-03' => 10], ['order_number' => '30650', 'date_ordered' => '2026-10-01']);
    $recent = orderWith(['UTMS02-03' => 5], ['order_number' => '30722', 'date_ordered' => '2026-11-20']);
    Sanctum::actingAs($this->admin);

    $this->getJson(route('api.v1.admin.purchase-orders.show', $late))->assertOk()
        ->assertJsonPath('order_number', '30650')
        ->assertJsonPath('items.0.item_code', 'UTMP02-03')
        ->assertJsonPath('is_late', true);

    $this->postJson(route('api.v1.admin.purchase-orders.remind-specialist', $recent))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['reminder' => 'Order #30722 is not late, so there is nothing to remind the Specialist about.']);

    // Sent to every Specialist (the test orders were uploaded by others too).
    $reminded = $this->postJson(route('api.v1.admin.purchase-orders.remind-specialist', $late))->assertOk();
    expect($reminded->json('message'))->toStartWith('The reminder has been sent to ')->toContain('Carlo Mendoza');
    $reminded
        ->assertJsonPath('reminded_by', 'Liza Garcia')
        ->assertJsonPath('can_remind', false)
        ->assertJsonPath('remind_again_on', '2026-11-30');
    Notification::assertSentTo($this->specialist, PurchaseOrderReminder::class);

    $this->postJson(route('api.v1.admin.purchase-orders.remind-specialist', $late))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['reminder' => 'The Specialist was already reminded about Order #30650. The next reminder can be sent on Nov 30, 2026.']);
});

test('the School Admin views Stock In, Payment History and Collections, but not the cashier\'s or the Specialist\'s orders', function () {
    Sanctum::actingAs($this->admin);

    $this->getJson(route('api.v1.admin.deliveries.index'))->assertOk();
    $this->getJson(route('api.v1.cashier.payments'))->assertOk()->assertJsonPath('filters.period', 'today');
    $this->getJson(route('api.v1.cashier.collections'))->assertOk()->assertJsonPath('filters.period', 'month');

    // Payments and orders stay the cashier's and the Specialist's (she records deliveries since 24 Nov 2026).
    $this->getJson(route('api.v1.cashier.dashboard'))->assertForbidden();
    $this->getJson(route('api.v1.cashier.awaiting'))->assertForbidden();
    $this->getJson(route('api.v1.specialist.orders.index'))->assertForbidden();
});

test('the phone is told whether a product comes in sizes or colors, so a tumbler reads "2 colors out"', function () {
    $tumbler = Product::factory()->create(['name' => 'STI Thermal Tumbler', 'status' => ProductStatus::Available, 'low_stock_alert_at' => 3]);
    ProductOption::factory()->for($tumbler)->create(['name' => 'Color', 'choices' => ['Black', 'Silver']]);
    ProductVariant::factory()->for($tumbler)->create(['combination' => 'Black', 'status' => ProductStatus::Available, 'stock_on_hand' => 0, 'reorder_point' => 10]);
    ProductVariant::factory()->for($tumbler)->create(['combination' => 'Silver', 'status' => ProductStatus::Available, 'stock_on_hand' => 0, 'reorder_point' => 10]);
    $shirt = Product::factory()->create(['name' => 'STI Department Shirt', 'status' => ProductStatus::Available, 'low_stock_alert_at' => 3]);
    ProductOption::factory()->for($shirt)->create(['name' => 'Size', 'choices' => ['S']]);
    ProductOption::factory()->for($shirt)->create(['name' => 'Color', 'choices' => ['Navy Blue'], 'position' => 1]);
    ProductVariant::factory()->for($shirt)->create(['combination' => 'S / Navy Blue', 'status' => ProductStatus::Available, 'stock_on_hand' => 0, 'reorder_point' => 10]);
    Sanctum::actingAs($this->admin);

    $this->getJson(route('api.v1.specialist.stock.index', ['stock' => 'out']))
        ->assertJsonPath('data.0.name', 'STI Department Shirt')
        ->assertJsonPath('data.0.option_name', null)
        ->assertJsonPath('data.1.name', 'STI Thermal Tumbler')
        ->assertJsonPath('data.1.option_name', 'color')
        ->assertJsonPath('data.1.sold_out_sizes', 2);

    $products = collect($this->getJson(route('api.v1.admin.dashboard'))->assertOk()->json('reorder.products'))->keyBy('product_name');
    expect($products['STI Thermal Tumbler']['option_name'])->toBe('color')
        ->and($products['STI Department Shirt']['option_name'])->toBeNull();
});

test('only the School Admin opens the School Admin screens', function () {
    $order = orderWith(['UTMP02-03' => 10], ['order_number' => '30650', 'date_ordered' => '2026-10-01']);

    foreach ([User::factory()->student()->create(), $this->specialist, User::factory()->cashier()->create()] as $other) {
        Sanctum::actingAs($other);
        $this->getJson(route('api.v1.admin.overview'))->assertForbidden();
        $this->getJson(route('api.v1.admin.dashboard'))->assertForbidden();
        $this->getJson(route('api.v1.admin.purchase-orders.find', ['number' => '30650']))->assertForbidden();
        $this->getJson(route('api.v1.admin.purchase-orders.show', $order))->assertForbidden();
        $this->postJson(route('api.v1.admin.purchase-orders.remind-specialist', $order))->assertForbidden();
    }
});

test('the cashier can now sign out on the phone, which ends that phone sign-in', function () {
    $cashier = User::factory()->cashier()->create(['password' => 'Demo@2026!']);
    $token = $this->postJson(route('api.v1.auth.login'), ['email' => $cashier->email, 'password' => 'Demo@2026!', 'device_name' => 'Phone'])->json('token');
    $this->withToken($token)->getJson(route('api.v1.auth.me'))->assertOk();
    $this->withToken($token)->postJson(route('api.v1.auth.logout'))->assertSuccessful();
    expect($cashier->tokens()->count())->toBe(0);
});

test('the website keeps one route to an eStore order, so its link helper still works', function () {
    // The phone has its own action: two routes on one action would turn
    // the website's PurchaseOrderController.show helper into a list.
    $routes = collect(Route::getRoutes()->getRoutes())
        ->filter(fn ($route): bool => $route->getActionName() === 'App\Http\Controllers\PurchaseOrderController@show');

    expect($routes)->toHaveCount(1)
        ->and($routes->first()->uri())->toBe('purchase-orders/{purchaseOrder}');
});

test('the School Admin uses the stock lookup and records a delivery on the phone, but not the Specialist\'s orders', function () {
    $admin = User::factory()->schoolAdmin()->create();
    $order = orderWith(['PRUM01-01' => 5]);
    Sanctum::actingAs($admin);

    $this->getJson(route('api.v1.specialist.stock.index', ['stock' => 'low']))->assertOk()->assertJsonStructure(['data', 'total']);
    $this->getJson(route('api.v1.specialist.deliveries.waiting'))->assertOk();
    $this->getJson(route('api.v1.specialist.deliveries.waiting-orders'))->assertOk()->assertJsonPath('data.0.id', $order->id);
    $this->getJson(route('api.v1.specialist.purchase-orders.waiting-items', $order))->assertOk()->assertJsonPath('groups.0.item_code', 'PRUM01-01');
    $this->postJson(route('api.v1.specialist.deliveries.store'), [...papers(),
        'items' => [['purchase_order_item_id' => itemOf($order, 'PRUM01-01'), 'quantity_received' => 5]],
    ])->assertCreated();

    expect($order->refresh()->quantity_received_total)->toBe(5)
        ->and(Delivery::sole()->recorded_by)->toBe($admin->id);

    $this->getJson(route('api.v1.specialist.dashboard'))->assertForbidden();
    $this->getJson(route('api.v1.specialist.orders.index'))->assertForbidden();
});
