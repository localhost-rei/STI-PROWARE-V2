<?php

use App\Enums\PreorderStatus;
use App\Enums\ProductStatus;
use App\Models\Preorder;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-29 10:00', 'Asia/Manila'));
    $this->juan = User::factory()->student()->create(['name' => 'Juan Dela Cruz']);

    // To order: preorders closed yesterday, Juan waits for 2 pieces.
    $this->bag = Product::factory()->create(['name' => 'STI Drawstring Bag', 'status' => ProductStatus::Preorder, 'preorders_close_on' => '2026-12-28']);
    $this->blue = ProductVariant::factory()->for($this->bag)->create();
    Preorder::factory()->forVariant($this->blue)->for($this->juan, 'student')->create(['quantity' => 2]);

    // Taking preorders: closes in 10 days.
    $calendar = Product::factory()->create(['name' => 'STI Desk Calendar 2027', 'status' => ProductStatus::Preorder, 'preorders_close_on' => '2027-01-08']);
    Preorder::factory()->forVariant(ProductVariant::factory()->for($calendar)->create())->create(['quantity' => 1]);

    // Back order: a sold-out size of a shirt for sale, 3 pieces waited for.
    $shirt = Product::factory()->create(['name' => 'STI Department Shirt', 'status' => ProductStatus::Available]);
    $this->soldOut = ProductVariant::factory()->for($shirt)->create(['stock_on_hand' => 0]);
    Preorder::factory()->forVariant($this->soldOut)->create(['quantity' => 3]);

    // Arrived: the students were told.
    $mug = Product::factory()->create(['name' => 'STI Mug', 'status' => ProductStatus::Available]);
    Preorder::factory()->forVariant(ProductVariant::factory()->for($mug)->create(['stock_on_hand' => 5]))->create(['quantity' => 1, 'status' => PreorderStatus::Arrived, 'arrived_at' => now()->subDays(3)]);

    Sanctum::actingAs(User::factory()->specialist()->create());
});

test('only the Specialist opens Preorders on the phone', function () {
    foreach ([User::factory()->schoolAdmin()->create(), User::factory()->cashier()->create(), $this->juan] as $user) {
        Sanctum::actingAs($user);
        $this->getJson(route('api.v1.specialist.preorders.index'))->assertForbidden();
    }
});

test('the phone lists the website\'s Preorders tabs, To order first, with each tab\'s products and the pieces', function () {
    $this->getJson(route('api.v1.specialist.preorders.index'))
        ->assertOk()
        ->assertJsonPath('counts', ['to_order' => 1, 'sold_out' => 1, 'open' => 1, 'arrived' => 1])
        ->assertJsonPath('pieces', 2)
        ->assertJsonPath('total', 1)
        ->assertJsonPath('data.0.name', 'STI Drawstring Bag')
        ->assertJsonPath('data.0.students_count', 1)
        ->assertJsonPath('data.0.variants.0.pieces', 2);

    $this->getJson(route('api.v1.specialist.preorders.index', ['stage' => 'sold_out']))
        ->assertJsonPath('data.0.name', 'STI Department Shirt')
        ->assertJsonPath('pieces', 3);

    $this->getJson(route('api.v1.specialist.preorders.index', ['stage' => 'arrived']))
        ->assertJsonPath('data.0.name', 'STI Mug')
        ->assertJsonPath('data.0.stage', 'arrived');
});

test('the search narrows every tab, and a wrong tab is refused with a reason', function () {
    $this->getJson(route('api.v1.specialist.preorders.index', ['search' => 'shirt']))
        ->assertJsonPath('counts', ['to_order' => 0, 'sold_out' => 1, 'open' => 0, 'arrived' => 0])
        ->assertJsonPath('total', 0);

    $this->getJson(route('api.v1.specialist.preorders.index', ['stage' => 'everything']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['stage' => 'Choose To order, Back Orders, Taking Preorders or Arrived.']);
});

test('one product shows its sizes, and who preordered comes page by page', function () {
    $this->getJson(route('api.v1.specialist.preorders.show', ['product' => $this->bag, 'stage' => 'to_order']))
        ->assertOk()
        ->assertJsonPath('name', 'STI Drawstring Bag')
        ->assertJsonPath('stage', 'to_order')
        ->assertJsonPath('pieces_total', 2)
        ->assertJsonPath('buyers_count', 1);

    $this->getJson(route('api.v1.specialist.preorders.buyers', ['product' => $this->bag, 'stage' => 'to_order']))
        ->assertOk()
        ->assertJsonPath('total', 1)
        ->assertJsonPath('data.0.student_name', 'Juan Dela Cruz')
        ->assertJsonPath('data.0.quantity', 2);
});

test('Change Dates on the phone sets the payment dates as on the website, and refuses a day that has passed', function () {
    Notification::fake();

    $this->patchJson(route('api.v1.specialist.preorders.payment-dates', $this->bag), ['preorder_pay_from' => '2026-12-29', 'preorders_close_on' => '2027-01-10'])
        ->assertOk()
        ->assertJsonPath('message', 'Payment dates for STI Drawstring Bag: Dec 29 to Jan 10, 2027. No one has an unpaid preorder now; new buyers see the dates.');

    expect($this->bag->refresh()->preorders_close_on->toDateString())->toBe('2027-01-10');

    $this->patchJson(route('api.v1.specialist.preorders.payment-dates', $this->bag), ['preorder_pay_from' => '2026-12-28', 'preorders_close_on' => '2027-01-10'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['preorder_pay_from' => 'The start date cannot be in the past.']);
});

test('Won\'t be restocked on the phone closes the preorders waiting for a sold-out size, and refuses a size in stock', function () {
    Notification::fake();

    $this->postJson(route('api.v1.specialist.preorders.not-restocked', $this->soldOut), ['reason' => 'Head Office no longer makes this size.'])
        ->assertOk()
        ->assertJsonPath('message', fn (string $message): bool => str_contains($message, 'has been marked as not restocked'));

    expect($this->soldOut->refresh()->not_restocked_at)->not->toBeNull()
        ->and(Preorder::query()->where('product_variant_id', $this->soldOut->id)->value('status'))->toBe(PreorderStatus::NotRestocked);

    $inStock = ProductVariant::factory()->for(Product::factory()->create(['status' => ProductStatus::Available]))->create(['stock_on_hand' => 4]);

    $this->postJson(route('api.v1.specialist.preorders.not-restocked', $inStock))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('reason');
});

test('the phone Dashboard shows the pieces to order in the eStore and those products', function () {
    $this->getJson(route('api.v1.specialist.dashboard'))
        ->assertOk()
        ->assertJsonPath('preorders.pieces', 2)
        ->assertJsonPath('preorders.count', 1)
        ->assertJsonPath('preorders.products.0.name', 'STI Drawstring Bag');
});

test('a closed preorder nobody bought is left out of To order on the Preorders page and the Dashboard, as it has nothing to order', function () {
    Product::factory()->create(['name' => 'STI Mouse Pad', 'status' => ProductStatus::Preorder, 'preorders_close_on' => '2026-12-20']);

    $this->getJson(route('api.v1.specialist.preorders.index'))
        ->assertJsonPath('counts.to_order', 1)
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.name', 'STI Drawstring Bag');

    $this->getJson(route('api.v1.specialist.dashboard'))
        ->assertJsonPath('preorders.count', 1)
        ->assertJsonCount(1, 'preorders.products')
        ->assertJsonPath('preorders.products.0.name', 'STI Drawstring Bag');
});
