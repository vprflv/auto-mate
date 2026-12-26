import { Settings } from 'lucide-react';
import type { ComponentProps } from 'react';

type Props = Pick<ComponentProps<'svg'>, 'className' | 'aria-hidden'>;

export default function SharedCatalogIcon(props: Props) {
    return (
        <svg {...props} viewBox="0 0 24 24" fill="currentColor" overflow="visible">
            <Settings size={12} x={6} y={-1.5} strokeWidth={2.25} />
            <circle cx="5.3" cy="14.2" r="1.85" />
            <circle cx="12" cy="14.2" r="1.85" />
            <circle cx="18.7" cy="14.2" r="1.85" />
            <path d="M2.6 22v-2a2.7 2.7 0 0 1 5.4 0v2Zm6.7 0v-2a2.7 2.7 0 0 1 5.4 0v2Zm6.7 0v-2a2.7 2.7 0 0 1 5.4 0v2Z" />
        </svg>
    );
}
