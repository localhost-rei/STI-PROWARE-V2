<?php

use App\Models\FreeUniformGroup;
use App\Models\FreeUniformStudent;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\UniformSet;
use App\Models\User;
use Carbon\CarbonImmutable;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-29 10:00', 'Asia/Manila'));
    $this->specialist = User::factory()->specialist()->create(['name' => 'Carlo Mendoza']);
    Sanctum::actingAs($this->specialist);

    // The BSTM set: the polo M is out of stock, everything else has 10.
    $this->set = UniformSet::factory()->create([
        'name' => 'BSTM',
        'blouse_product_id' => phoneUniformProduct('BSTM Blouse', ['S' => 10])->id,
        'polo_product_id' => phoneUniformProduct('BSTM Polo', ['M' => 0, 'L' => 10])->id,
        'pants_product_id' => phoneUniformProduct('BSTM Pants', ['M' => 10])->id,
        'skirt_product_id' => phoneUniformProduct('BSTM Skirt', ['S' => 10])->id,
    ]);
});

/**
 * A product with a Size option and this many pieces of each size.
 *
 * @param  array<string, int>  $stock
 */
function phoneUniformProduct(string $name, array $stock): Product
{
    $product = Product::factory()->create(['name' => $name, 'low_stock_alert_at' => 0]);

    foreach (array_keys($stock) as $position => $size) {
        ProductVariant::factory()->for($product)->create([
            'combination' => "Size: {$size}",
            'choices' => [['option' => 'Size', 'choice' => $size]],
            'stock_on_hand' => $stock[$size],
            'position' => $position,
        ]);
    }

    return $product;
}

function phoneUniformSize(?int $productId, string $size): ProductVariant
{
    return ProductVariant::query()->where('product_id', $productId)->where('combination', "Size: {$size}")->sole();
}

/**
 * Five students of the set with a polo L and pants M; the last one with the
 * polo M, which is out of stock.
 *
 * @return list<array<string, mixed>>
 */
function phoneFreeStudents(UniformSet $set): array
{
    return array_map(fn (int $number): array => [
        'name' => $number === 1 ? 'Juan Dela Cruz' : 'Student '.chr(64 + $number),
        'enrollment_form_number' => "EF-2026-110{$number}",
        'course_section' => 'BSTM 1-A',
        'uniform_set_id' => $set->id,
        'top_kind' => 'polo',
        'top_variant_id' => phoneUniformSize($set->polo_product_id, $number === 5 ? 'M' : 'L')->id,
        'bottom_kind' => 'pants',
        'pants_variant_id' => phoneUniformSize($set->pants_product_id, 'M')->id,
    ], range(1, 5));
}

test('only the Specialist opens Free Uniforms on the phone', function () {
    foreach ([User::factory()->schoolAdmin()->create(), User::factory()->cashier()->create(), User::factory()->student()->create()] as $user) {
        Sanctum::actingAs($user);

        $this->getJson(route('api.v1.specialist.free-uniforms.index'))->assertForbidden();
        $this->postJson(route('api.v1.specialist.free-uniforms.store'), [])->assertForbidden();
    }
});

test('a group is recorded from the phone, and a piece out of stock is pending', function () {
    $this->getJson(route('api.v1.specialist.free-uniforms.form'))
        ->assertOk()
        ->assertJsonPath('sets.0.name', 'BSTM')
        ->assertJsonPath('sets.0.polo.sizes.0.label', 'M')
        ->assertJsonPath('sets.0.polo.sizes.0.free_to_sell', 0)
        ->assertJsonPath('group_size', 5)
        ->assertJsonPath('today', '2026-12-29');

    $this->postJson(route('api.v1.specialist.free-uniforms.store'), ['enrolled_on' => '2026-12-29', 'note' => 'Enrolled together', 'students' => phoneFreeStudents($this->set)])
        ->assertCreated()
        ->assertJsonPath('message', "The group of 5 students has been recorded. 9 pieces have been given. Pending (out of stock): Student E: Polo M. Give them from the group's details after Stock In.")
        ->assertJsonPath('still_to_give', ['Student E: Polo M']);

    expect(FreeUniformGroup::sole()->recorded_by)->toBe($this->specialist->id)
        ->and(phoneUniformSize($this->set->polo_product_id, 'L')->stock_on_hand)->toBe(6);
});

test('the phone shows each reason the group cannot be recorded, under its field', function () {
    $students = phoneFreeStudents($this->set);
    $students[1]['enrollment_form_number'] = $students[0]['enrollment_form_number'];

    $this->postJson(route('api.v1.specialist.free-uniforms.store'), ['enrolled_on' => '2026-12-30', 'students' => array_slice($students, 0, 4)])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['enrolled_on', 'students', 'students.1.enrollment_form_number']);

    expect(FreeUniformGroup::count())->toBe(0);
});

test('the groups are listed by tab with their counts, found by a student, and opened', function () {
    $this->postJson(route('api.v1.specialist.free-uniforms.store'), ['enrolled_on' => '2026-12-29', 'students' => phoneFreeStudents($this->set)])->assertCreated();
    $group = FreeUniformGroup::sole();

    $this->getJson(route('api.v1.specialist.free-uniforms.index'))
        ->assertOk()
        ->assertJsonPath('data.0.id', $group->id)
        ->assertJsonPath('data.0.still_to_give', 1)
        ->assertJsonPath('counts', ['all' => 1, 'still_to_give' => 1, 'given' => 0])
        ->assertJsonPath('summary.still_to_give', 1);

    $this->getJson(route('api.v1.specialist.free-uniforms.index', ['show' => 'given']))->assertJsonCount(0, 'data');
    $this->getJson(route('api.v1.specialist.free-uniforms.index', ['search' => 'juan dela']))->assertJsonPath('counts.all', 1);
    $this->getJson(route('api.v1.specialist.free-uniforms.index', ['search' => 'Rosa']))->assertJsonPath('counts.all', 0);

    $this->getJson(route('api.v1.specialist.free-uniforms.show', $group->id))
        ->assertOk()
        ->assertJsonPath('students.4.name', 'Student E')
        ->assertJsonPath('students.4.top.given', false)
        ->assertJsonPath('students.4.top.size', 'M')
        ->assertJsonPath('students.4.pants.given', true);

    $this->getJson(route('api.v1.specialist.free-uniforms.show', $group->id + 1))->assertNotFound();
});

test('Give Now on the phone refuses while out of stock, then gives the recorded size', function () {
    $this->postJson(route('api.v1.specialist.free-uniforms.store'), ['enrolled_on' => '2026-12-29', 'students' => phoneFreeStudents($this->set)])->assertCreated();
    $owed = FreeUniformStudent::query()->stillOwed()->sole();

    $this->postJson(route('api.v1.specialist.free-uniforms.give', $owed))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['pieces' => 'Still out of stock: Polo M. Give it after Stock In.']);

    phoneUniformSize($this->set->polo_product_id, 'M')->forceFill(['stock_on_hand' => 2])->save();

    $this->postJson(route('api.v1.specialist.free-uniforms.give', $owed))
        ->assertOk()
        ->assertJsonPath('message', '1 piece has been given to Student E.');

    $this->postJson(route('api.v1.specialist.free-uniforms.give', $owed))
        ->assertJsonValidationErrors(['pieces' => 'Student E already got the whole set.']);
});

test('the phone Dashboard shows the students still waiting and the groups', function () {
    $this->postJson(route('api.v1.specialist.free-uniforms.store'), ['enrolled_on' => '2026-12-29', 'students' => phoneFreeStudents($this->set)])->assertCreated();

    $this->getJson(route('api.v1.specialist.dashboard'))
        ->assertOk()
        ->assertJsonPath('free_uniforms', ['still_to_give' => 1, 'groups' => 1]);
});
