import AuthLayoutTemplate from '@/layouts/auth/auth-simple-layout';

export default function AuthLayout({
    title = '',
    description = '',
    asideTitle,
    asideLine,
    children,
}: {
    title?: string;
    description?: string;
    asideTitle?: string;
    asideLine?: string;
    children: React.ReactNode;
}) {
    return (
        <AuthLayoutTemplate
            title={title}
            description={description}
            asideTitle={asideTitle}
            asideLine={asideLine}
        >
            {children}
        </AuthLayoutTemplate>
    );
}
