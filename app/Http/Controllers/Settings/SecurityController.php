<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\PasswordUpdateRequest;
use App\Services\Auth\SignOutOtherDevices;
use Illuminate\Http\RedirectResponse;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;

/**
 * Your password: changed with the current one. Students change it on their
 * My Account page, the staff on Account Settings. (Two-step login and
 * passkeys are not used in PROWARE for now.)
 */
class SecurityController extends Controller
{
    /**
     * Everyone changes the password on one page with their name (My Account
     * for buyers, Account Settings for the staff), so old links open it.
     */
    public function edit(): RedirectResponse
    {
        return to_route('profile.edit');
    }

    public function update(PasswordUpdateRequest $request): RedirectResponse
    {
        $request->user()->update([
            'password' => $request->password,
        ]);

        // Whoever knew the old password is signed out: other browsers and every phone.
        SignOutOtherDevices::handle($request->user(), $request->session()->getId());

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Your password has been changed. You were signed out on every other device and phone.']);

        return back();
    }
}
