import React from 'react';
import {cn} from '@/src/lib/utils';

export type M3ButtonVariant =
  | 'filled'
  | 'tonal'
  | 'outlined'
  | 'text'
  | 'hero-filled'
  | 'hero-tonal';

interface M3ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: M3ButtonVariant;
  compact?: boolean;
  children: React.ReactNode;
}

/**
 * Tactile Frosted Glass Pill Button with Depth Outlines.
 * Enforces mobile >=44px touch targets (48px default) and calm low-glare contrast
 * across both Light Frosted and Dark Smoked themes.
 */
export function M3Button({
  variant = 'tonal',
  compact = false,
  className = '',
  children,
  ...rest
}: M3ButtonProps) {
  const sizeClass = compact
    ? 'min-h-[44px] px-4 py-2 text-xs'
    : 'min-h-[48px] px-5 py-2.5 text-sm';

  const variantClasses: Record<M3ButtonVariant, string> = {
    filled:
      'glass-btn bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] hover:brightness-105',
    tonal:
      'glass-btn text-[var(--md-on-surface)]',
    outlined:
      'glass-btn bg-transparent text-[var(--md-on-surface)] hover:bg-[var(--glass-btn-bg)]',
    text:
      'min-h-[44px] px-3.5 text-[var(--md-primary)] hover:bg-[var(--glass-btn-bg)] border border-transparent hover:border-[var(--depth-border)] transition-colors',
    'hero-filled':
      'glass-btn bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]',
    'hero-tonal':
      'glass-btn text-[var(--md-on-surface)]',
  };

  return (
    <button
      type={rest.type || 'button'}
      className={cn(
        'relative overflow-hidden inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap shrink-0 cursor-pointer select-none active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)] disabled:opacity-45 disabled:pointer-events-none',
        sizeClass,
        variantClasses[variant],
        className,
      )}
      {...rest}
    >
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </button>
  );
}
