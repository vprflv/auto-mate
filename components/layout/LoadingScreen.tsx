import { Settings } from 'lucide-react';

export default function LoadingScreen({ message }: { message: string }) {
    return (
        <div data-carr-light-palette className="flex min-h-screen items-center justify-center bg-[var(--bg)] transition-colors duration-200">
            <div role="status" className="flex flex-col items-center gap-4">
                <Settings
                    aria-hidden="true"
                    className="h-10 w-10 text-[var(--link)] motion-safe:animate-spin"
                    strokeWidth={1.5}
                />
                <p className="text-sm text-[var(--text-muted)]">{message}</p>
            </div>
        </div>
    );
}
