<?php

use App\Enums\ProductStatus;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\User;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->specialist = User::factory()->specialist()->create(['name' => 'Carlo Mendoza']);
    Sanctum::actingAs($this->specialist);
    $this->product = Product::factory()->create(['name' => 'STI Thermal Tumbler', 'status' => ProductStatus::Available]);
    $this->black = ProductVariant::factory()->for($this->product)->create([
        'combination' => 'Color: Black',
        'choices' => [['option' => 'Color', 'choice' => 'Black']],
        'stock_on_hand' => 1,
        'held_pieces' => 1,
    ]);
    $this->blue = ProductVariant::factory()->for($this->product)->create([
        'combination' => 'Color: Blue',
        'choices' => [['option' => 'Color', 'choice' => 'Blue']],
        'stock_on_hand' => 9,
        'preorder_held_pieces' => 1,
    ]);
});

test('the phone gets the reasons and each color with its stock and held pieces', function () {
    $this->getJson(route('api.v1.specialist.products.adjustments.show', $this->product))
        ->assertOk()
        ->assertJsonPath('product.stock_on_hand', 10)
        ->assertJsonPath('reasons.*.label', ['Damaged', 'Lost', 'Recount', 'Returned to Head Office', 'Other'])
        ->assertJsonPath('variants.0.label', 'Black')
        ->assertJsonPath('variants.0.held_pieces', 1)
        ->assertJsonPath('variants.1.stock_on_hand', 9)
        ->assertJsonPath('variants.1.held_pieces', 1)
        ->assertJsonPath('variants.1.last_piece_cost_centavos', null);
});

test('the phone takes damaged pieces out with the website message', function () {
    $this->postJson(route('api.v1.specialist.products.adjustments.store', $this->product), [
        'reason' => 'damaged',
        'items' => [['product_variant_id' => $this->blue->id, 'amount' => '2']],
    ])
        ->assertOk()
        ->assertJsonPath('message', 'Stock of STI Thermal Tumbler adjusted (Damaged): Blue 9 → 7 pcs (−2 pcs).');

    expect($this->blue->refresh()->stock_on_hand)->toBe(7);
});

test('the phone gets the website reason when a held piece is taken out', function () {
    $this->postJson(route('api.v1.specialist.products.adjustments.store', $this->product), [
        'reason' => 'lost',
        'items' => [['product_variant_id' => $this->black->id, 'amount' => '1']],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['items.0.amount' => '1 pc is held for orders and arrived preorders, so the shelf cannot have fewer. Cancel those first, or count again.']);

    expect($this->black->refresh()->stock_on_hand)->toBe(1);
});

test('a count that goes up asks why there are more pieces', function () {
    $this->postJson(route('api.v1.specialist.products.adjustments.store', $this->product), [
        'reason' => 'recount',
        'items' => [['product_variant_id' => $this->blue->id, 'amount' => '11', 'unit_cost' => '300']],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['note' => 'Write why there are more pieces, e.g. Found 1 in the back room.']);

    expect($this->blue->refresh()->stock_on_hand)->toBe(9);
});

test('the school admin cannot adjust stock from the phone', function () {
    Sanctum::actingAs(User::factory()->schoolAdmin()->create());

    $this->postJson(route('api.v1.specialist.products.adjustments.store', $this->product), [
        'reason' => 'damaged',
        'items' => [['product_variant_id' => $this->blue->id, 'amount' => '2']],
    ])->assertForbidden();

    expect($this->blue->refresh()->stock_on_hand)->toBe(9);
});
