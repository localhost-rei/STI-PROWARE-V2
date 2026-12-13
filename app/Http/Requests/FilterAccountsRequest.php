<?php

namespace App\Http\Requests;

use App\Services\Auth\ManagedAccounts;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * The search and filter of User Accounts, in the Specialist's Maintenance
 * and on the School Admin's User Accounts page.
 */
class FilterAccountsRequest extends FormRequest
{
    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'show' => ['nullable', Rule::in(ManagedAccounts::choicesFor($this->user()))],
            'search' => ['nullable', 'string', 'max:120'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'show' => $this->user()->isSchoolAdmin()
                ? 'Choose All, Specialist, Cashier, Locked or Deactivated.'
                : 'Choose All, Students, STI Staff or Locked.',
            'search' => 'Search with 120 characters or fewer.',
        ];
    }

    public function show(): string
    {
        return $this->filled('show') ? $this->string('show')->value() : 'all';
    }

    public function search(): ?string
    {
        $search = trim((string) $this->input('search', ''));

        return $search === '' ? null : $search;
    }
}
