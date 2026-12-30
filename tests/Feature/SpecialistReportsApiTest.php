<?php

use App\Enums\DeliveryStatus;
use App\Enums\OrderStatus;
use App\Enums\ProductStatus;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\PurchaseOrder;
use App\Models\User;
use Carbon\CarbonImmutable;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-30 10:00', 'Asia/Manila'));
    Sanctum::actingAs(User::factory()->specialist()->create());
});

/**
 * A released order line of this product, sold for $lineTotal at $cost.
 */
function reportSale(string $name, int $pieces, int $lineTotal, int $cost, CarbonImmutable $releasedAt): void
{
    $variant = ProductVariant::factory()->for(Product::factory()->create(['name' => $name]))->create();
    $order = Order::factory()->create(['status' => OrderStatus::PickedUp, 'picked_up_at' => $releasedAt]);

    OrderItem::factory()->for($order)->create([
        'product_variant_id' => $variant->id, 'product_name' => $name, 'quantity' => $pieces, 'quantity_short' => 0,
        'unit_price_centavos' => intdiv($lineTotal, $pieces), 'line_total_centavos' => $lineTotal, 'cost_centavos' => $cost,
    ]);
}

test('Sales gives the four cards and the sales by product for the period', function () {
    reportSale('STI Bucket Hat', 3, 105000, 60000, now()->subDay()->toImmutable());
    reportSale('STI Pencil Case', 2, 32000, 40000, now()->subMonths(2)->toImmutable());

    $this->getJson(route('api.v1.specialist.reports.sales'))
        ->assertOk()
        ->assertJsonPath('period.period', 'all')
        ->assertJsonPath('cards.sales_centavos', 137000)
        ->assertJsonPath('cards.orders', 2)
        ->assertJsonPath('cards.pieces', 5)
        ->assertJsonPath('cards.cost_centavos', 100000)
        ->assertJsonPath('cards.profit_centavos', 37000)
        ->assertJsonPath('cards.below_cost_loss_centavos', 8000)
        ->assertJsonPath('cards.below_cost_lines', 1)
        ->assertJsonPath('total', 2)
        ->assertJsonPath('data.0.name', 'STI Bucket Hat')
        ->assertJsonPath('data.0.pieces', 3)
        ->assertJsonPath('data.0.profit_centavos', 45000);

    // This Month leaves out the sale from two months ago.
    $this->getJson(route('api.v1.specialist.reports.sales', ['period' => 'month']))
        ->assertOk()
        ->assertJsonPath('cards.sales_centavos', 105000)
        ->assertJsonPath('total', 1);

    // The Below-Cost Loss card: only the product sold below cost; the cards stay the same.
    $this->getJson(route('api.v1.specialist.reports.sales', ['only' => 'below_cost']))
        ->assertOk()
        ->assertJsonPath('cards.sales_centavos', 137000)
        ->assertJsonPath('total', 1)
        ->assertJsonPath('data.0.name', 'STI Pencil Case')
        ->assertJsonPath('data.0.profit_centavos', -8000);
});

test('a wrong period is refused with the website\'s reason', function () {
    $this->getJson(route('api.v1.specialist.reports.sales', ['period' => 'custom', 'date_from' => '2026-12-20', 'date_to' => '2026-12-01']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['date_to' => 'The "To" date cannot be before the "From" date.']);

    $this->getJson(route('api.v1.specialist.reports.cancelled', ['period' => 'year']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['period' => 'Choose Today, This Week, This Month, This Semester, This School Year, All Time, or From and To days.']);
});

test('Inventory gives the purchase cards and the eStore orders, newest first', function () {
    PurchaseOrder::factory()->create(['order_number' => '31401', 'date_ordered' => '2026-11-04', 'total_amount_centavos' => 120000]);
    PurchaseOrder::factory()->create(['order_number' => '31522', 'date_ordered' => '2026-11-19', 'total_amount_centavos' => 230220]);

    $this->getJson(route('api.v1.specialist.reports.inventory'))
        ->assertOk()
        ->assertJsonPath('cards.purchases_centavos', 350220)
        ->assertJsonPath('cards.purchase_orders', 2)
        ->assertJsonPath('total', 2)
        ->assertJsonPath('data.0.order_number', '31522')
        ->assertJsonPath('data.0.date_ordered', '2026-11-19')
        ->assertJsonPath('data.0.status_label', 'Awaiting Delivery');
});

test('the Not Received card lists only the eStore orders closed with some missing', function () {
    $short = PurchaseOrder::factory()
        ->withItems([['item_code' => 'PRSH01-01', 'quantity_ordered' => 10, 'quantity_delivered' => 4, 'preorder_quantity' => 0, 'unit_price_centavos' => 1000, 'amount_centavos' => 10000]])
        ->create(['order_number' => '31514', 'date_ordered' => '2026-11-15', 'total_amount_centavos' => 10000]);
    $short->forceFill(['delivery_status' => DeliveryStatus::CompletedShort])->save();
    PurchaseOrder::factory()->create(['order_number' => '31522', 'date_ordered' => '2026-11-19', 'total_amount_centavos' => 230220]);

    $this->getJson(route('api.v1.specialist.reports.inventory', ['only' => 'short']))
        ->assertOk()
        ->assertJsonPath('cards.purchase_orders', 2)
        ->assertJsonPath('cards.not_received_centavos', 6000)
        ->assertJsonPath('cards.short_orders', 1)
        ->assertJsonPath('total', 1)
        ->assertJsonPath('data.0.order_number', '31514')
        ->assertJsonPath('data.0.total_centavos', 4000)
        ->assertJsonPath('data.0.not_received_centavos', 6000);
});
test('Reorder gives the counts and what to reorder, out of stock first', function () {
    $product = Product::factory()->create(['name' => 'STI Department Shirt', 'status' => ProductStatus::Available, 'low_stock_alert_at' => 5]);
    ProductVariant::factory()->for($product)->create(['combination' => 'Size: M', 'choices' => [['option' => 'Size', 'choice' => 'M']], 'stock_on_hand' => 2, 'reorder_point' => 5]);
    ProductVariant::factory()->for($product)->create(['combination' => 'Size: L', 'choices' => [['option' => 'Size', 'choice' => 'L']], 'stock_on_hand' => 0, 'reorder_point' => 5]);
    ProductVariant::factory()->for($product)->create(['combination' => 'Size: S', 'choices' => [['option' => 'Size', 'choice' => 'S']], 'stock_on_hand' => 40, 'reorder_point' => 5]);

    $this->getJson(route('api.v1.specialist.reports.reorder'))
        ->assertOk()
        ->assertJsonPath('cards', ['all' => 2, 'out_of_stock' => 1, 'reorder' => 1, 'on_order' => 0])
        ->assertJsonPath('data.0.variant_label', 'L')
        ->assertJsonPath('data.0.status_label', 'Out of stock')
        ->assertJsonPath('data.1.variant_label', 'M')
        ->assertJsonPath('data.1.free_to_sell', 2)
        ->assertJsonPath('data.1.status', 'reorder');

    // A card shows only its list; the counts stay the same.
    $this->getJson(route('api.v1.specialist.reports.reorder', ['status' => 'out_of_stock']))
        ->assertOk()
        ->assertJsonPath('cards.all', 2)
        ->assertJsonPath('total', 1)
        ->assertJsonPath('data.0.variant_label', 'L');
    $this->getJson(route('api.v1.specialist.reports.reorder', ['status' => 'on_order']))
        ->assertOk()
        ->assertJsonPath('total', 0);
});

test('Cancelled gives the counts and the cancelled orders, newest first', function () {
    $juan = User::factory()->student()->create(['name' => 'Juan Dela Cruz']);
    $older = Order::factory()->for($juan, 'student')->create(['status' => OrderStatus::Cancelled, 'total_centavos' => 30000, 'cancelled_at' => now()->subDays(3)]);
    OrderItem::factory()->for($older)->create();
    $newer = Order::factory()->for($juan, 'student')->create(['status' => OrderStatus::Cancelled, 'total_centavos' => 37500, 'cancelled_at' => now()->subDay()]);
    OrderItem::factory()->for($newer)->create(['product_name' => 'STI Enamel Pin']);
    Order::factory()->for($juan, 'student')->create();

    $this->getJson(route('api.v1.specialist.reports.cancelled'))
        ->assertOk()
        ->assertJsonPath('cards', ['orders' => 2, 'orders_centavos' => 67500, 'preorders' => 0, 'preorders_centavos' => 0])
        ->assertJsonPath('total', 2)
        ->assertJsonPath('data.0.number', $newer->number)
        ->assertJsonPath('data.0.buyer_name', 'Juan Dela Cruz')
        ->assertJsonPath('data.0.items_text', 'STI Enamel Pin')
        ->assertJsonPath('data.0.cancelled_by', 'Buyer');

    // The Cancelled Preorders card: none here; the counts stay the same.
    $this->getJson(route('api.v1.specialist.reports.cancelled', ['type' => 'preorder']))
        ->assertOk()
        ->assertJsonPath('cards.orders', 2)
        ->assertJsonPath('total', 0);
    $this->getJson(route('api.v1.specialist.reports.cancelled', ['type' => 'order']))
        ->assertOk()
        ->assertJsonPath('total', 2);
});

test('only the Specialist sees the reports', function (string $role) {
    Sanctum::actingAs(User::factory()->{$role}()->create());

    $this->getJson(route('api.v1.specialist.reports.sales'))->assertForbidden();
    $this->getJson(route('api.v1.specialist.reports.reorder'))->assertForbidden();
})->with(['cashier', 'schoolAdmin', 'student']);
