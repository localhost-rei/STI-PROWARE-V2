<?php

use App\Models\PurchaseOrder;
use App\Models\User;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    Storage::fake('local');
    $this->specialist = User::factory()->specialist()->create(['name' => 'Carlo Mendoza']);
    Sanctum::actingAs($this->specialist);
});

test('the phone gets what was read from the pasted email', function () {
    $this->postJson(route('api.v1.specialist.purchase-orders.scan'), ['email_text' => estoreOrderEmail()])
        ->assertOk()
        ->assertJsonPath('scan.order_number', '30722')
        ->assertJsonPath('scan.ordered_by', 'Manilyn Bioc')
        ->assertJsonPath('scan.total_amount_centavos', 600000)
        ->assertJsonPath('scan.items.0.item_code', 'SSIF001-001')
        ->assertJsonPath('scan.items.0.quantity_ordered', 3000)
        ->assertJsonPath('scan.warnings', [])
        ->assertJsonPath('duplicate', null)
        ->assertJsonPath('already_waiting', []);

    expect(PurchaseOrder::count())->toBe(0);
});

test('an empty paste or an unreadable email is refused with the reason', function () {
    $this->postJson(route('api.v1.specialist.purchase-orders.scan'), ['email_text' => ''])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email_text' => 'Paste the order details email from the eStore.']);

    $this->postJson(route('api.v1.specialist.purchase-orders.scan'), ['email_text' => 'Order # : 30722'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email_text' => 'PROWARE could not find the item table']);
});

test('the phone saves the pasted order as a purchase order waiting to arrive', function () {
    $this->postJson(route('api.v1.specialist.purchase-orders.store'), ['email_text' => estoreOrderEmail()])
        ->assertOk()
        ->assertJsonPath('message', 'Order #30722 has been saved');

    $purchaseOrder = PurchaseOrder::sole();

    expect($purchaseOrder)
        ->uploaded_by->toBe($this->specialist->id)
        ->original_file_name->toBe('Pasted email')
        ->quantity_ordered_total->toBe(3000)
        ->and($purchaseOrder->items()->sole()->item_code)->toBe('SSIF001-001')
        ->and(Storage::disk('local')->get($purchaseOrder->document_path))->toBe(estoreOrderEmail());
});

test('an order already in PROWARE is shown and cannot be saved again', function () {
    $this->postJson(route('api.v1.specialist.purchase-orders.store'), ['email_text' => estoreOrderEmail()])->assertOk();

    $this->postJson(route('api.v1.specialist.purchase-orders.scan'), ['email_text' => estoreOrderEmail()])
        ->assertOk()
        ->assertJsonPath('duplicate.uploaded_by', 'Carlo Mendoza');

    $this->postJson(route('api.v1.specialist.purchase-orders.store'), ['email_text' => estoreOrderEmail()])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['save' => 'Order #30722 was already uploaded on']);

    expect(PurchaseOrder::count())->toBe(1)
        ->and(Storage::disk('local')->allFiles('purchase-orders'))->toHaveCount(1);
});

test('items still waiting on another order are pointed out', function () {
    $this->postJson(route('api.v1.specialist.purchase-orders.store'), ['email_text' => estoreOrderEmail()])->assertOk();

    $this->postJson(route('api.v1.specialist.purchase-orders.scan'), ['email_text' => estoreOrderEmail(orderNumber: '30800')])
        ->assertOk()
        ->assertJsonPath('already_waiting.0.item_code', 'SSIF001-001')
        ->assertJsonPath('already_waiting.0.order_number', '30722')
        ->assertJsonPath('already_waiting.0.remaining', 3000);
});

test('an order with warnings is saved only once they are checked', function () {
    $email = estoreOrderEmail(total: '₱ 6,500.00');

    $this->postJson(route('api.v1.specialist.purchase-orders.scan'), ['email_text' => $email])
        ->assertOk()
        ->assertJsonPath('scan.warnings.0.blocking', false);

    $this->postJson(route('api.v1.specialist.purchase-orders.store'), ['email_text' => $email])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['warnings_checked' => 'Confirm that you have checked the warnings above.']);

    $this->postJson(route('api.v1.specialist.purchase-orders.store'), ['email_text' => $email, 'warnings_checked' => true])
        ->assertOk();

    expect(PurchaseOrder::count())->toBe(1);
});

test('an order with a must fix problem cannot be saved', function () {
    $email = estoreOrderEmail(orderNumber: '');

    $this->postJson(route('api.v1.specialist.purchase-orders.scan'), ['email_text' => $email])
        ->assertOk()
        ->assertJsonPath('scan.warnings.0.blocking', true);

    $this->postJson(route('api.v1.specialist.purchase-orders.store'), ['email_text' => $email, 'warnings_checked' => true])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['save' => 'This order cannot be saved because some essential details could not be read.']);

    expect(PurchaseOrder::count())->toBe(0)
        ->and(Storage::disk('local')->allFiles('purchase-orders'))->toBe([]);
});

test('only the specialist and the school admin can scan an order', function () {
    Sanctum::actingAs(User::factory()->cashier()->create());

    $this->postJson(route('api.v1.specialist.purchase-orders.scan'), ['email_text' => estoreOrderEmail()])->assertForbidden();
    $this->postJson(route('api.v1.specialist.purchase-orders.store'), ['email_text' => estoreOrderEmail()])->assertForbidden();
});
