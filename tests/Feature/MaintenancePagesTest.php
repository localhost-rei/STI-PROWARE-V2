<?php

use App\Enums\UserRole;
use App\Models\MaintenanceChange;
use App\Models\User;
use App\Services\Shop\StoreNotice;
use Carbon\CarbonImmutable;
use Inertia\Testing\AssertableInertia as Assert;

/*
 * Maintenance in the sidebar's sub-menu (13 Dec 2026): System Settings (with
 * the Purchase Limit Exceptions), User Accounts, the Store Notice and Change
 * History, each its own page.
 */

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-13 10:00', 'Asia/Manila'));
    $this->specialist = User::factory()->specialist()->create(['name' => 'Carlo Mendoza']);
    $this->student = User::factory()->student()->create(['name' => 'Juan Dela Cruz', 'email' => 'delacruz.123456@sti.edu.ph', 'student_id' => '02000123456']);
});

test('each part of Maintenance is its own page, and the old tab addresses open them', function () {
    $this->actingAs($this->specialist);

    $this->get(route('maintenance.index'))->assertInertia(fn (Assert $page) => $page
        ->component('maintenance/index')
        ->has('mostPerItem')
        ->has('buyersAllowedMore')
        ->missing('accounts'));
    $this->get(route('maintenance.accounts'))->assertInertia(fn (Assert $page) => $page->component('maintenance/user-accounts')->has('accounts.rows.data', 1));
    $this->get(route('maintenance.store-notice'))->assertInertia(fn (Assert $page) => $page->component('maintenance/store-notice')->where('notice', null)->where('today', '2026-12-13'));
    $this->get(route('maintenance.history'))->assertInertia(fn (Assert $page) => $page->component('maintenance/change-history')->has('changes.data', 0));

    $this->get(route('maintenance.index', ['tab' => 'accounts', 'show' => 'locked']))->assertRedirect(route('maintenance.accounts', ['show' => 'locked']));
});

test('only the Specialist opens and changes Maintenance', function () {
    $cashier = User::factory()->create(['role' => UserRole::Cashier]);

    foreach ([$this->student, $cashier, User::factory()->schoolAdmin()->create()] as $user) {
        $this->actingAs($user);

        foreach (['maintenance.accounts', 'maintenance.store-notice', 'maintenance.history'] as $page) {
            $this->get(route($page))->assertForbidden();
        }

        $this->getJson(route('maintenance.buyers', ['search' => 'Juan']))->assertForbidden();
        $this->put(route('maintenance.store-notice.save'), ['message' => 'Closed', 'from' => '2026-12-13', 'until' => '2026-12-20'])->assertForbidden();
        $this->delete(route('maintenance.store-notice.remove'))->assertForbidden();
    }

    expect(StoreNotice::current())->toBeNull();
});

test('settings and purchase limit exceptions are written in Change History, newest first', function () {
    $this->actingAs($this->specialist);

    $this->patch(route('maintenance.most-per-item'), ['most_per_item' => '50'])->assertSessionHasNoErrors();
    // Saving the same value again changes nothing, so nothing is written.
    $this->patch(route('maintenance.most-per-item'), ['most_per_item' => '50'])->assertSessionHasNoErrors();

    $this->travel(1)->minutes();
    $this->post(route('maintenance.buyers-allowed-more.store'), ['email' => $this->student->email, 'most_per_item' => '500'])->assertSessionHasNoErrors();
    $this->travel(1)->minutes();
    $this->delete(route('maintenance.buyers-allowed-more.destroy', $this->student))->assertSessionHasNoErrors();

    expect(MaintenanceChange::query()->count())->toBe(3);
    expect(MaintenanceChange::query()->oldest('id')->first())
        ->subject->toBe('Maximum Quantity per Item')
        ->before->toBe('99 pieces')
        ->after->toBe('50 pieces')
        ->user_id->toBe($this->specialist->id);

    $this->get(route('maintenance.history'))->assertInertia(fn (Assert $page) => $page
        ->has('changes.data', 3)
        ->where('changes.data.0.subject', 'Purchase Limit Exception: Juan Dela Cruz')
        ->where('changes.data.0.before', '500 pieces')
        ->where('changes.data.0.after', 'Removed: back to 50 pieces')
        ->where('changes.data.0.by', 'Carlo Mendoza')
        ->where('changes.data.1.before', "50 pieces (everyone's limit)")
        ->where('changes.data.1.after', '500 pieces'));

    $this->get(route('maintenance.history', ['search' => 'juan']))->assertInertia(fn (Assert $page) => $page
        ->has('changes.data', 2)
        ->where('filters.search', 'juan'));
    $this->get(route('maintenance.history', ['search' => 'Carlo']))->assertInertia(fn (Assert $page) => $page->has('changes.data', 3));
    $this->get(route('maintenance.history', ['search' => str_repeat('a', 121)]))->assertRedirect(route('maintenance.history'));
});

test('the Store Notice shows at the top of the store only between its dates', function () {
    $this->actingAs($this->specialist)
        ->put(route('maintenance.store-notice.save'), ['message' => '  The PROWARE office is closed   Dec 24 to Jan 2.  ', 'from' => '2026-12-20', 'until' => '2027-01-04'])
        ->assertSessionHasNoErrors()
        ->assertInertiaFlash('toast.message', 'The store notice has been saved.');

    expect(StoreNotice::current())->toBe(['message' => 'The PROWARE office is closed Dec 24 to Jan 2.', 'from' => '2026-12-20', 'until' => '2027-01-04']);
    $this->get(route('maintenance.store-notice'))->assertInertia(fn (Assert $page) => $page->where('notice.status', 'waiting'));
    expect(MaintenanceChange::query()->sole())
        ->subject->toBe('Store Notice')
        ->before->toBeNull()
        ->after->toBe('The PROWARE office is closed Dec 24 to Jan 2. (Dec 20, 2026 to Jan 4, 2027)');

    auth()->logout();
    $this->get(route('home'))->assertInertia(fn (Assert $page) => $page->where('store_notice', null));

    $this->travelTo(CarbonImmutable::parse('2026-12-24 08:00', 'Asia/Manila'));
    $this->get(route('home'))->assertInertia(fn (Assert $page) => $page->where('store_notice', 'The PROWARE office is closed Dec 24 to Jan 2.'));
    $this->actingAs($this->student)->get(route('home'))->assertInertia(fn (Assert $page) => $page->where('store_notice', 'The PROWARE office is closed Dec 24 to Jan 2.'));
    // Staff pages do not carry it.
    $this->actingAs($this->specialist)->get(route('maintenance.index'))->assertInertia(fn (Assert $page) => $page->where('store_notice', null));

    $this->travelTo(CarbonImmutable::parse('2027-01-05 08:00', 'Asia/Manila'));
    auth()->logout();
    $this->get(route('home'))->assertInertia(fn (Assert $page) => $page->where('store_notice', null));
    $this->actingAs($this->specialist)->get(route('maintenance.store-notice'))->assertInertia(fn (Assert $page) => $page->where('notice.status', 'ended'));
});

test('saving the Store Notice explains what is wrong', function (array $sent, array $errors) {
    $this->actingAs($this->specialist)
        ->put(route('maintenance.store-notice.save'), $sent)
        ->assertSessionHasErrors($errors);

    expect(StoreNotice::current())->toBeNull();
    expect(MaintenanceChange::query()->count())->toBe(0);
})->with([
    'nothing filled in' => [['message' => '', 'from' => '', 'until' => ''], [
        'message' => 'Enter the message buyers will see.',
        'from' => 'Choose the first day to show it.',
        'until' => 'Choose the last day to show it.',
    ]],
    'too long' => [['message' => str_repeat('a', 201), 'from' => '2026-12-13', 'until' => '2026-12-20'], ['message' => 'Shorten the message to 200 characters or fewer.']],
    'last day before the first' => [['message' => 'Closed', 'from' => '2026-12-20', 'until' => '2026-12-19'], ['until' => 'The last day cannot be before the first day, or in the past.']],
    'last day in the past' => [['message' => 'Closed', 'from' => '2026-12-01', 'until' => '2026-12-12'], ['until' => 'The last day cannot be before the first day, or in the past.']],
]);

test('removing the Store Notice takes it off the store and is written in Change History', function () {
    $this->actingAs($this->specialist)
        ->put(route('maintenance.store-notice.save'), ['message' => 'Closed today.', 'from' => '2026-12-13', 'until' => '2026-12-13'])
        ->assertSessionHasNoErrors();

    $this->delete(route('maintenance.store-notice.remove'))
        ->assertInertiaFlash('toast.message', 'The store notice has been removed.');

    expect(StoreNotice::current())->toBeNull();
    expect(MaintenanceChange::query()->latest('id')->first())
        ->before->toBe('Closed today. (Dec 13, 2026 to Dec 13, 2026)')
        ->after->toBe('Removed');
    $this->delete(route('maintenance.store-notice.remove'))->assertNotFound();
});

test('Add Exception finds buyers by name, email or ID number to pick from', function () {
    $this->actingAs($this->specialist);
    User::factory()->create(['name' => 'Juana Dela Torre', 'role' => UserRole::Employee, 'employee_id' => 'EMP-0300']);
    User::factory()->create(['name' => 'Juan Cashier', 'role' => UserRole::Cashier]);

    $this->getJson(route('maintenance.buyers', ['search' => 'juan']))
        ->assertOk()
        ->assertJsonCount(2, 'buyers')
        ->assertJsonPath('buyers.0.name', 'Juan Dela Cruz')
        ->assertJsonPath('buyers.0.id_number', '02000123456')
        ->assertJsonPath('buyers.0.most_per_item', null)
        ->assertJsonPath('buyers.1.name', 'Juana Dela Torre')
        ->assertJsonPath('more', false);
    $this->getJson(route('maintenance.buyers', ['search' => '0200012']))->assertJsonCount(1, 'buyers');
    $this->getJson(route('maintenance.buyers', ['search' => 'DELACRUZ.123']))->assertJsonPath('buyers.0.email', 'delacruz.123456@sti.edu.ph');
    $this->getJson(route('maintenance.buyers', ['search' => 'j']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['search' => 'Enter at least 2 characters of the name, email or ID number.']);

    User::factory()->student()->count(9)->sequence(fn ($sequence) => ['name' => "Student Batch {$sequence->index}"])->create();
    $this->getJson(route('maintenance.buyers', ['search' => 'Batch']))
        ->assertJsonCount(8, 'buyers')
        ->assertJsonPath('more', true);
});
