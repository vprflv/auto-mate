'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { ComponentProps, ComponentType, CSSProperties, KeyboardEvent, ReactNode, UIEvent } from 'react';

import {
    ChevronLeft,
    ChevronRight,
    ClipboardPlus,
    History,
    Pencil,
    Trash2,
} from 'lucide-react';

import type { CarSection } from '@/features/garage/car/types/types';

import SharedCatalogIcon from './SharedCatalogIcon';
import styles from './CarSectionNav.module.css';

type SectionIconProps = Pick<ComponentProps<'svg'>, 'className' | 'aria-hidden'>;

function OverviewCarIcon({ 'aria-hidden': ariaHidden }: SectionIconProps) {
    return (
        <span
            aria-hidden={ariaHidden}
            className={styles.overviewMask}
            style={{ maskImage: 'url("/images/garage-overview-icon.png")' }}
        />
    );
}

function CatalogGearIcon({ children, ...props }: SectionIconProps & { children: ReactNode }) {
    return (
        <svg
            {...props}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M10.2 4.2V1.7h3.6v2.5l2.4 1 1.8-1.8L20.6 6l-1.8 1.8 1 2.4h2.5v3.6h-2.5
                l-1 2.4 1.8 1.8-2.6 2.6-1.8-1.8-2.4 1v2.5h-3.6v-2.5l-2.4-1L6 20.6 3.4 18l1.8-1.8-1-2.4H1.7v-3.6h2.5
                l1-2.4L3.4 6 6 3.4l1.8 1.8Z"
            />
            <g fill="currentColor" stroke="none">{children}</g>
        </svg>
    );
}

function PersonalCatalogIcon(props: SectionIconProps) {
    return (
        <CatalogGearIcon {...props}>
            <circle cx="12" cy="9.3" r="2.3" />
            <path d="M8 16.8v-.7a4 4 0 0 1 8 0v.7Z" />
        </CatalogGearIcon>
    );
}

const MENU = [
    {
        id: 'overview',
        label: 'Обзор',
        icon: OverviewCarIcon,
    },
    {
        id: 'catalog',
        label: 'Мой каталог',
        icon: PersonalCatalogIcon,
    },
    {
        id: 'ai-catalog',
        label: 'Общий каталог',
        icon: SharedCatalogIcon,
    },
    {
        id: 'service',
        label: 'История ТО',
        icon: History,
    },
    {
        id: 'add-service',
        label: 'Добавить ТО',
        icon: ClipboardPlus,
    },
    {
        id: 'edit',
        label: 'Редактировать',
        icon: Pencil,
    },
    {
        id: 'danger',
        label: 'Удаление авто',
        icon: Trash2,
    },
] satisfies {
    id: CarSection;
    label: string;
    icon: ComponentType<SectionIconProps>;
}[];
type Props = {
    section: CarSection;
    onChange: (section: CarSection) => void;
    contentId?: string;
};

type TileStyle = CSSProperties & {
    '--section-offset': number;
    '--section-scale': number;
    '--section-drop': string;
    '--section-turn': string;
    '--section-opacity': number;
};

function getOffset(
    index: number,
    activeIndex: number
): number {
    return index - activeIndex;
}

function isSwipeMenu(viewport: HTMLDivElement) {
    return getComputedStyle(viewport).scrollSnapType === 'x mandatory';
}

export default function CarSectionNav({
                                          section,
                                          onChange,
                                          contentId = 'car-section-content',
                                      }: Props) {
    const buttons = useRef(
        new Map<CarSection, HTMLButtonElement>()
    );
    const viewportRef = useRef<HTMLDivElement>(null);
    const [swipeHintSeen, setSwipeHintSeen] = useState(false);

    const activeIndex = MENU.findIndex(
        (item) => item.id === section
    );
    const showSwipeHint = activeIndex === 0 && !swipeHintSeen;

    useLayoutEffect(() => {
        const viewport = viewportRef.current;
        if (!viewport) return;

        const alignActiveTab = () => {
            if (isSwipeMenu(viewport)) {
                viewport.scrollLeft = activeIndex * viewport.clientWidth;
            }
        };

        alignActiveTab();
        const observer = new ResizeObserver(alignActiveTab);
        observer.observe(viewport);
        return () => observer.disconnect();
    }, [activeIndex]);

    const handleScroll = (event: UIEvent<HTMLDivElement>) => {
        const viewport = event.currentTarget;
        if (!isSwipeMenu(viewport) || !viewport.clientWidth) return;

        const index = Math.round(viewport.scrollLeft / viewport.clientWidth);
        const next = MENU[index];
        const settled = Math.abs(viewport.scrollLeft - index * viewport.clientWidth) <= 1;
        if (settled && next && next.id !== section) {
            setSwipeHintSeen(true);
            onChange(next.id);
        }
    };

    const move = (
        direction: number,
        focusTab = false
    ) => {
        const nextIndex = Math.max(
            0,
            Math.min(
                MENU.length - 1,
                activeIndex + direction
            )
        );

        if (nextIndex === activeIndex) return;

        const viewport = viewportRef.current;
        if (viewport && isSwipeMenu(viewport)) setSwipeHintSeen(true);

        const nextSection: CarSection = MENU[nextIndex].id;

        onChange(nextSection);

        const nextButton = buttons.current.get(nextSection);

        if (focusTab && nextButton) {
            nextButton.focus({ preventScroll: true });
        }
    };

    const handleKeyDown = (
        event: KeyboardEvent<HTMLDivElement>
    ) => {
        if (
            event.key !== 'ArrowLeft' &&
            event.key !== 'ArrowRight'
        ) {
            return;
        }

        event.preventDefault();

        const target = event.target;

        const focusTab =
            target instanceof HTMLElement &&
            Boolean(target.closest('[role="tab"]'));

        move(
            event.key === 'ArrowRight' ? 1 : -1,
            focusTab
        );
    };

    return (
        <div
            className={styles.root}
            data-swipe-hint={showSwipeHint}
            onKeyDown={handleKeyDown}
        >
            <button
                type="button"
                className={styles.arrow}
                data-direction="previous"
                data-at-edge={activeIndex === 0}
                aria-label="Предыдущий раздел"
                onClick={() => move(-1)}
            >
                <ChevronLeft size={48} strokeWidth={1.4} aria-hidden="true" />
            </button>

            <div
                ref={viewportRef}
                className={styles.viewport}
                role="tablist"
                aria-label="Разделы автомобиля"
                aria-orientation="horizontal"
                onScroll={handleScroll}
            >
                {MENU.map((item, index) => {
                    const offset = getOffset(
                        index,
                        activeIndex
                    );

                    const distance = Math.abs(offset);
                    const active = offset === 0;
                    const Icon = item.icon;

                    const tileStyle: TileStyle = {
                        '--section-offset': offset,

                        '--section-scale': active
                            ? 1.08
                            : distance === 1
                                ? 0.8
                                : 0.64,

                        '--section-drop': active
                            ? '0px'
                            : distance === 1
                                ? '13px'
                                : '23px',

                        '--section-turn':
                            offset === 0
                                ? '0deg'
                                : offset < 0
                                    ? '16deg'
                                    : '-16deg',

                        '--section-opacity': active
                            ? 1
                            : distance === 1
                                ? 0.8
                                : 0.46,

                        zIndex: 5 - distance,
                    };

                    return (
                        <button
                            key={item.id}
                            ref={(element: HTMLButtonElement | null) => {
                                if (element) {
                                    buttons.current.set(item.id, element);
                                } else {
                                    buttons.current.delete(item.id);
                                }
                            }}
                            type="button"
                            id={`${contentId}-tab-${item.id}`}
                            role="tab"
                            aria-selected={active}
                            aria-controls={contentId}
                            tabIndex={active ? 0 : -1}
                            data-danger={
                                item.id === 'danger'
                            }
                            className={styles.tab}
                            style={tileStyle}
                            onClick={() =>
                                onChange(item.id)
                            }
                        >
                            <span className={styles.tile}>
                                <Icon
                                    className={styles.icon}
                                    aria-hidden="true"
                                />
                            </span>

                            <span className={styles.label}>
                                {item.label}
                            </span>
                            {index === 0 && showSwipeHint && (
                                <span className={styles.swipeHint} aria-hidden="true" />
                            )}
                        </button>
                    );
                })}
            </div>

            <button
                type="button"
                className={styles.arrow}
                data-direction="next"
                data-at-edge={activeIndex === MENU.length - 1}
                aria-label="Следующий раздел"
                onClick={() => move(1)}
            >
                <ChevronRight size={48} strokeWidth={1.4} aria-hidden="true" />
            </button>
        </div>
    );
}
