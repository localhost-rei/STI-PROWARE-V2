<?php

use App\Enums\ProductStatus;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\User;
use Carbon\CarbonImmutable;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-29 10:00', 'Asia/Manila'));
    $this->specialist = User::factory()->specialist()->create(['name' => 'Carlo Mendoza']);
    Sanctum::actingAs($this->specialist);
});

/**
 * An Available tumbler at ₱480 a piece with 12 in stock.
 *
 * @param  array<string, mixed>  $attributes
 */
function phoneSaleProduct(array $attributes = []): Product
{
    $product = Product::factory()->create(['name' => 'STI Thermal Tumbler', 'status' => ProductStatus::Available, 'price_centavos' => 48000, ...$attributes]);
    ProductVariant::factory()->for($product)->create(['stock_on_hand' => 12]);

    return $product;
}

test('the phone gets the put on sale details the website uses', function () {
    $product = phoneSaleProduct();

    $this->getJson(route('api.v1.specialist.products.sale.show', $product))
        ->assertOk()
        ->assertJsonPath('name', 'STI Thermal Tumbler')
        ->assertJsonPath('piece_price_centavos', 48000)
        ->assertJsonPath('stock_on_hand', 12)
        ->assertJsonPath('sale', null)
        ->assertJsonPath('max_days', 90);
});

test('the phone puts a product on sale with the website message', function () {
    $product = phoneSaleProduct();

    $this->postJson(route('api.v1.specialist.products.sale.store', $product), ['sale_price' => '399', 'days' => '7'])
        ->assertOk()
        ->assertJsonPath('message', 'STI Thermal Tumbler is On Sale until Jan 5, 2027 11:59 PM. Buyers see it under On Sale in the store.');

    expect($product->refresh())
        ->status->toBe(ProductStatus::OnSale)
        ->sale_price_centavos->toBe(39900);
});

test('the phone gets the website reason when the sale price is refused', function () {
    $product = phoneSaleProduct();

    $this->postJson(route('api.v1.specialist.products.sale.store', $product), ['sale_price' => '500', 'days' => '7'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['sale_price' => 'The sale price must be lower than ₱480.00, the price per piece.']);

    expect($product->refresh()->status)->toBe(ProductStatus::Available);
});

test('the phone ends a sale early, and only a product on sale', function () {
    $product = phoneSaleProduct(['status' => ProductStatus::OnSale, 'sale_price_centavos' => 39900, 'sale_ends_at' => now()->addDays(7)]);

    $this->deleteJson(route('api.v1.specialist.products.sale.destroy', $product))
        ->assertOk()
        ->assertJsonPath('message', 'The sale of STI Thermal Tumbler has ended. It is back to its normal price.');

    expect($product->refresh()->status)->toBe(ProductStatus::Available);

    $this->deleteJson(route('api.v1.specialist.products.sale.destroy', $product))->assertNotFound();
});

test('the school admin cannot put products on sale from the phone', function () {
    Sanctum::actingAs(User::factory()->schoolAdmin()->create());
    $product = phoneSaleProduct();

    $this->postJson(route('api.v1.specialist.products.sale.store', $product), ['sale_price' => '399', 'days' => '7'])->assertForbidden();

    expect($product->refresh()->status)->toBe(ProductStatus::Available);
});

test('the product page shows the price, the sale and whether it can be put on sale', function () {
    $available = phoneSaleProduct();
    $onSale = phoneSaleProduct(['name' => 'STI Umbrella', 'status' => ProductStatus::OnSale, 'sale_price_centavos' => 39900, 'sale_ends_at' => now()->addDays(7)->endOfDay()]);
    $draft = phoneSaleProduct(['name' => 'STI Cap', 'status' => ProductStatus::Draft]);

    $this->getJson(route('api.v1.specialist.stock.show', $available))
        ->assertOk()
        ->assertJsonPath('price.status_label', 'Available')
        ->assertJsonPath('price.normal_low', 48000)
        ->assertJsonPath('price.sale_low', null)
        ->assertJsonPath('price.can_sell', true);

    $this->getJson(route('api.v1.specialist.stock.show', $onSale))
        ->assertJsonPath('price.status_label', 'On Sale')
        ->assertJsonPath('price.sale_low', 39900)
        ->assertJsonPath('price.sale_ends_at', '2027-01-05T23:59:59+08:00')
        ->assertJsonPath('price.can_sell', true);

    $this->getJson(route('api.v1.specialist.stock.show', $draft))
        ->assertJsonPath('price.can_sell', false);
});
