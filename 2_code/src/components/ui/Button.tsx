import React from 'react';
import { Loader2 } from 'lucide-react';

type Variant = 'primary' | 'secondary' | 'ok' | 'no' | 'quiet';

const VARIANTS: Record<Variant, string> = {
  // Grün nur für die wichtigste Aktion eines Bereichs
  primary:
    'border-accent-500 bg-accent-500 text-on-accent font-semibold enabled:hover:bg-accent-400',
  secondary: 'border-control bg-transparent text-fg font-medium enabled:hover:bg-raised',
  ok: 'border-ok bg-transparent text-ok font-semibold enabled:hover:bg-ok/10',
  no: 'border-no bg-transparent text-no font-semibold enabled:hover:bg-no/10',
  quiet:
    'border-transparent bg-transparent text-muted font-medium enabled:hover:bg-raised enabled:hover:text-fg',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

/** Gemeinsamer Button: leicht abgerundet, flach und mindestens 44 Pixel hoch */
export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  type = 'button',
  isLoading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  disabled,
  className = '',
  children,
  ...props
}) => (
  <button
    type={type}
    disabled={disabled || isLoading}
    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-[15px] leading-tight transition-colors cursor-pointer disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:text-muted ${VARIANTS[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
    {...props}
  >
    {isLoading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : leftIcon}
    {children}
    {!isLoading && rightIcon}
  </button>
);
