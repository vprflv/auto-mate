import HomeAuthForm from '@/features/auth/components/HomeAuthForm';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string | string[], next?: string | string[] }> }) {
    const { mode, next } = await searchParams;
    const initialMode = mode === 'register' ? 'register' : 'login';
    return (
        <div data-carr-light-palette className="min-h-screen bg-[var(--bg)] text-[var(--text)] relative">
            <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none [html[data-theme=light]_&]:hidden">
                <div
                    className="absolute inset-0 bg-cover bg-center bg-no-repeat"
                    style={{
                        backgroundImage: "url('/images/head_green.jpg')",
                        backgroundPosition: 'center top',
                    }}
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/50 to-black/80" />
            </div>

            <div className="relative z-10">
                <HomeAuthForm key={initialMode} initialMode={initialMode} destination={next === 'wrkspacr' ? '/wrkspacr' : '/garage'} />
            </div>
        </div>
    );
}