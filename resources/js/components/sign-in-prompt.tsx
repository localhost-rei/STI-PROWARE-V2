import { Link } from '@inertiajs/react';
import { ShoppingCart, X } from 'lucide-react';
import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { login } from '@/routes';

const SignInPromptContext = createContext<() => void>(() => {});

/**
 * Anyone can browse the storefront; signing in is only asked for when they
 * try to add something to the cart. Wrap the storefront in this provider and
 * call `useSignInPrompt()` to open the sign-in window.
 */
export function SignInPromptProvider({ children }: { children: ReactNode }) {
    const [open, setOpen] = useState(false);

    return (
        <SignInPromptContext.Provider value={() => setOpen(true)}>
            {children}
            <SignInPromptDialog open={open} onOpenChange={setOpen} />
        </SignInPromptContext.Provider>
    );
}

export function useSignInPrompt(): () => void {
    return useContext(SignInPromptContext);
}

/**
 * The Microsoft logo used on "Sign in with Microsoft" buttons.
 */
export function MicrosoftLogo({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 21 21" className={className} aria-hidden="true">
            <rect x="1" y="1" width="9" height="9" fill="#f25022" />
            <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
            <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
            <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
        </svg>
    );
}

/**
 * The Microsoft 365 sign-in popup, all navy like the store banner (31 Dec
 * 2026, the user's design C): it always opens in the middle of the screen,
 * however far the page is scrolled, and only the X closes it. For now "Sign
 * in with Microsoft" is a placeholder: when it is connected, it will send
 * the person to Microsoft's own sign-in page for their STI account (PROWARE
 * never asks for their Microsoft password itself), then bring them back
 * signed in.
 */
function SignInPromptDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const [triedMicrosoft, setTriedMicrosoft] = useState(false);

    const changeOpen = (isOpen: boolean) => {
        if (!isOpen) {
            setTriedMicrosoft(false);
        }

        onOpenChange(isOpen);
    };

    return (
        <Dialog open={open} onOpenChange={changeOpen}>
            <DialogContent className="gap-0 overflow-hidden rounded-3xl border-0 bg-[linear-gradient(160deg,#0b1f4d,#1d4ed8)] p-0 text-white shadow-2xl sm:max-w-md [&>button:last-child]:hidden">
                <DialogClose className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-xl bg-white/12 text-white transition hover:bg-white/25 active:scale-95">
                    <X size={20} />
                    <span className="sr-only">Close</span>
                </DialogClose>

                <div className="px-8 pt-11 pb-8 text-center">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFD400] text-[#0b1f4d]">
                        <ShoppingCart size={30} />
                    </div>

                    <DialogTitle className="mt-5 text-2xl font-bold text-white">
                        Sign in to{' '}
                        <span className="text-[#FFD400]">continue</span>
                    </DialogTitle>
                    <DialogDescription className="mt-2 text-[0.94rem] leading-6 text-white/80">
                        Use your STI Microsoft 365 account to add to cart, save
                        items, or preorder.
                    </DialogDescription>

                    <button
                        type="button"
                        onClick={() => setTriedMicrosoft(true)}
                        className="mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-white px-5 text-[0.94rem] font-bold text-[#0b1f4d] shadow-sm transition hover:bg-blue-50 active:scale-[0.98]"
                        data-test="microsoft-sign-in-button"
                    >
                        <MicrosoftLogo className="h-5 w-5" />
                        Sign in with Microsoft
                    </button>

                    {triedMicrosoft && (
                        <div
                            role="status"
                            className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm leading-6 text-amber-900"
                        >
                            <p className="font-black">Not connected yet</p>
                            <p className="mt-1">
                                When Microsoft 365 is connected, this button
                                will open Microsoft's sign-in page for your STI
                                account, then bring you back here signed in.
                            </p>
                        </div>
                    )}

                    <p className="mt-6 border-t border-white/15 pt-5 text-sm text-white/75">
                        Staff, or a student with a PROWARE account?{' '}
                        <Link
                            href={login()}
                            className="font-bold text-[#FFD400] hover:underline"
                        >
                            Sign in with your email and password
                        </Link>
                    </p>
                </div>
            </DialogContent>
        </Dialog>
    );
}
