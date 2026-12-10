import React, {useRef, useState} from 'react';

export type M3ButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text' | 'hero-filled' | 'hero-tonal';

interface RippleItem {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface M3ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: M3ButtonVariant;
  compact?: boolean;
  children: React.ReactNode;
}

export function M3Button({
  variant = 'filled',
  compact = false,
  className = '',
  onPointerDown,
  children,
  ...rest
}: M3ButtonProps) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const nextId = useRef(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerDown?.(e);
    if (rest.disabled) return;
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const x = e.clientX - rect.left - size / 2;
    const y = e.clientY - rect.top - size / 2;
    const id = ++nextId.current;
    setRipples((prev) => [...prev.slice(-2), {id, x, y, size}]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 520);
  };

  const sizeClass = compact
    ? 'min-h-[40px] px-4 py-2 text-xs'
    : 'min-h-[48px] px-6 py-2.5 text-sm';

  const variantClasses: Record<M3ButtonVariant, string> = {
    filled:
      'bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:brightness-105 active:brightness-95',
    tonal:
      'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-105 active:brightness-95',
    outlined:
      'bg-transparent text-[var(--md-primary)] border border-[var(--md-outline)] hover:bg-[var(--md-surface-container-high)]',
    text:
      'bg-transparent text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] px-3',
    'hero-filled':
      'bg-[var(--md-hero-btn-bg)] text-[var(--md-hero-btn-fg)] hover:brightness-95 active:brightness-90',
    'hero-tonal':
      'bg-[var(--md-hero-tonal-bg)] text-[var(--md-hero-tonal-fg)] border border-white/20 hover:brightness-110',
  };

  return (
    <button
      ref={btnRef}
      type={rest.type || 'button'}
      onPointerDown={handlePointerDown}
      className={`relative overflow-hidden inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap shrink-0 cursor-pointer select-none transition-[transform,background-color,filter] duration-200 ease-[cubic-bezier(0.2,0,0,1)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)] disabled:opacity-40 disabled:pointer-events-none ${sizeClass} ${variantClasses[variant]} ${className}`}
      {...rest}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          className="m3-ripple-dot"
          style={{
            left: r.x,
            top: r.y,
            width: r.size,
            height: r.size,
          }}
          aria-hidden="true"
        />
      ))}
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </button>
  );
}
