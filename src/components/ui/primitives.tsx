import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] border border-line-strong bg-hover px-1 font-sans text-[10.5px] font-medium text-muted',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  shortcut?: string;
  active?: boolean;
  tipSide?: 'bottom' | 'top' | 'left';
};

/** Square icon button with a hover tooltip (label + optional shortcut). */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, shortcut, active, tipSide = 'bottom', className, children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-pressed={active}
      className={cn(
        'group/tip focus-ring relative inline-flex size-8 shrink-0 items-center justify-center rounded-[9px] text-muted transition-colors duration-150',
        'hover:bg-hover hover:text-fg disabled:pointer-events-none disabled:opacity-35',
        active && 'bg-violet/15 text-fg shadow-[inset_0_0_0_1px_rgba(139,124,246,0.45)]',
        className,
      )}
      {...rest}
    >
      {children}
      <span
        role="tooltip"
        className={cn(
          'pointer-events-none absolute z-50 hidden whitespace-nowrap rounded-md border border-line bg-elevated px-2 py-1 text-[11.5px] font-medium text-fg opacity-0 shadow-lg backdrop-blur-md transition-opacity delay-300 duration-150 group-hover/tip:opacity-100 md:flex md:items-center md:gap-1.5',
          tipSide === 'bottom' && 'top-[calc(100%+8px)] left-1/2 -translate-x-1/2',
          tipSide === 'top' && 'bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2',
          tipSide === 'left' && 'right-[calc(100%+8px)] top-1/2 -translate-y-1/2',
        )}
      >
        {label}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </span>
    </button>
  );
});

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', className, children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        'focus-ring inline-flex select-none items-center justify-center gap-1.5 rounded-[10px] font-medium transition-[background,color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
        size === 'md' ? 'h-9 px-3.5 text-[13px]' : 'h-8 px-2.5 text-[12.5px]',
        variant === 'primary' &&
          'bg-[linear-gradient(135deg,#ff6b5b_0%,#8b7cf6_55%,#6d5ff0_100%)] text-white shadow-[0_8px_24px_-10px_rgba(139,124,246,0.9),inset_0_1px_0_rgba(255,255,255,0.25)] hover:brightness-110',
        variant === 'secondary' && 'border border-line-strong bg-hover text-fg hover:bg-[color-mix(in_srgb,var(--hover)_200%,transparent)]',
        variant === 'ghost' && 'text-muted hover:bg-hover hover:text-fg',
        variant === 'danger' && 'text-[#ff7a6b] hover:bg-[rgba(255,107,91,0.12)]',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});

export function GroupDot({ color, className }: { color: string; className?: string }) {
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', className)} style={{ background: color, boxShadow: `0 0 8px ${color}80` }} />;
}
