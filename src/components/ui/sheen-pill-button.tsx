import * as React from 'react';
import {cn} from '@/src/lib/utils';

export interface SheenPillButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  width?: number | 'auto';
  height?: number;
  highlight?: number;
  labelClassName?: string;
}

/**
 * Sheen Pill Button — Cankat UI (cankat.art/components/sheen-pill-button)
 * Layered frosted glass pill featuring shade veil, 45deg light-band, and rim-wire.
 * Supports Cankat UI numeric width/height defaults as well as fluid 'auto' width for mobile CTAs,
 * with light/dark label contrast tuned for both Light Frosted and Dark Smoked themes.
 */
export const SheenPillButton = React.forwardRef<HTMLButtonElement, SheenPillButtonProps>(
  (
    {
      children,
      className,
      labelClassName,
      width = 180,
      height = 52,
      highlight = 15,
      type = 'button',
      disabled,
      style,
      ...props
    },
    ref,
  ) => {
    const isNumericWidth = typeof width === 'number';
    const buttonWidth = isNumericWidth ? width : undefined;
    const veilWidth = isNumericWidth ? Math.max(0, width - 16) : 'calc(100% - 16px)';
    const veilHeight = Math.max(0, height - 16);
    const rimWidth = isNumericWidth ? Math.max(0, width - 9) : 'calc(100% - 9px)';
    const rimHeight = Math.max(0, height - 9);

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        data-slot="sheen-pill-button"
        className={cn(
          'group relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-3 overflow-hidden border border-double border-[rgba(51,51,51,0.12)] dark:border-[rgba(255,255,255,0.18)] bg-[rgba(255,255,255,0.42)] dark:bg-[rgba(255,255,255,0.10)] backdrop-blur-[10px] brightness-[1.04]',
          'transition-[transform,background-color,box-shadow,filter] duration-250 ease-linear motion-reduce:transition-none',
          'hover:scale-[1.02] hover:bg-[rgba(255,255,255,0.52)] dark:hover:bg-[rgba(255,255,255,0.15)] hover:brightness-110',
          'active:scale-[0.985] motion-reduce:hover:scale-100',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--glass-accent)]',
          'disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
          '[box-shadow:inset_2px_-2px_1px_-1px_rgba(255,255,255,0.92),inset_-2px_2px_1px_-1px_rgba(255,255,255,0.92),inset_6px_-6px_1px_-6px_rgba(255,255,255,0.55),inset_-6px_6px_1px_-6px_rgba(255,255,255,0.55),inset_0_0_2px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.16)]',
          'dark:[box-shadow:inset_2px_-2px_1px_-1px_rgba(255,255,255,0.72),inset_-2px_2px_1px_-1px_rgba(255,255,255,0.68),inset_6px_-6px_1px_-6px_rgba(255,255,255,0.42),inset_-6px_6px_1px_-6px_rgba(255,255,255,0.42),inset_0_0_2px_rgba(0,0,0,0.85),0_6px_16px_rgba(0,0,0,0.34)]',
          'hover:[box-shadow:inset_2px_-2px_1px_-1px_rgba(255,255,255,0.96),inset_-2px_2px_1px_-1px_rgba(255,255,255,0.96),inset_6px_-6px_1px_-6px_rgba(255,255,255,0.68),inset_-6px_6px_1px_-6px_rgba(255,255,255,0.68),inset_0_0_2px_rgba(0,0,0,0.5),0_6px_16px_rgba(0,0,0,0.2)]',
          'dark:hover:[box-shadow:inset_2px_-2px_1px_-1px_rgba(255,255,255,0.86),inset_-2px_2px_1px_-1px_rgba(255,255,255,0.84),inset_6px_-6px_1px_-6px_rgba(255,255,255,0.52),inset_-6px_6px_1px_-6px_rgba(255,255,255,0.52),inset_0_0_2px_rgba(0,0,0,0.75),0_8px_20px_rgba(0,0,0,0.4)]',
          className,
        )}
        style={{
          width: buttonWidth,
          minHeight: height,
          height,
          borderRadius: 9999,
          ...style,
        }}
        {...props}
      >
        <span
          aria-hidden="true"
          data-layer="sheen-shade-veil"
          className="pointer-events-none absolute top-[35%] left-1/2 z-0 -translate-x-1/2 border border-[rgba(0,0,0,0.55)] dark:border-[rgba(0,0,0,0.88)] blur-sm transition-[opacity,transform,filter] duration-250 ease-linear group-hover:opacity-80 group-hover:blur-md motion-reduce:transition-none"
          style={{
            width: veilWidth,
            height: veilHeight,
            borderRadius: 9999,
          }}
        />
        <span
          aria-hidden="true"
          data-layer="sheen-light-band"
          className="pointer-events-none absolute inset-0 z-10 opacity-80 blur-[7px] transition-[opacity,transform,filter] duration-250 ease-linear group-hover:scale-105 group-hover:opacity-100 group-hover:blur-[9px] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          style={{
            borderRadius: 9999,
            background: `linear-gradient(45deg, rgba(255,255,255,0.82) 0%, transparent ${highlight}%, transparent calc(100% - ${highlight}%), rgba(255,255,255,0.82) 100%)`,
          }}
        />
        <span
          aria-hidden="true"
          data-layer="sheen-rim-wire"
          className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 border border-[rgba(255,255,255,0.38)] dark:border-[rgba(255,255,255,0.24)] blur-[1px] transition-[border-color,opacity] duration-250 ease-linear group-hover:border-[rgba(255,255,255,0.65)] dark:group-hover:border-[rgba(255,255,255,0.5)] group-hover:opacity-100 motion-reduce:transition-none"
          style={{
            width: rimWidth,
            height: rimHeight,
            borderRadius: 9999,
          }}
        />
        <span
          data-layer="sheen-label-well"
          className="relative z-30 flex h-full w-full items-center justify-center gap-2 px-5"
        >
          <span
            data-layer="sheen-label"
            className={cn(
              'inline-flex items-center justify-center gap-2 text-sm font-semibold leading-none whitespace-nowrap text-[#1e222b] dark:text-[#f4f7fc] filter-[drop-shadow(0_1px_2px_rgba(255,255,255,0.45))] dark:filter-[drop-shadow(0_2px_6px_rgba(0,0,0,0.45))] transition-[color,filter,transform] duration-250 ease-linear group-hover:translate-y-[-0.5px] group-hover:text-[#0d1016] dark:group-hover:text-white motion-reduce:transition-none motion-reduce:group-hover:translate-y-0',
              labelClassName,
            )}
          >
            {children}
          </span>
        </span>
      </button>
    );
  },
);

SheenPillButton.displayName = 'SheenPillButton';
