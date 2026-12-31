import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type CardVariant = 'default' | 'elevated' | 'interactive';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  children: ReactNode;
}

const variantClasses: Record<CardVariant, string> = {
  default: 'border border-line-subtle bg-elevated shadow-xs',
  elevated: 'border border-line-subtle bg-elevated shadow-elevated',
  interactive:
    'border border-line-subtle bg-elevated shadow-xs transition-all duration-150 hover:border-line-strong hover:shadow-elevated',
};

export function Card({ variant = 'default', className, children, ...props }: CardProps) {
  return (
    <div className={cn('rounded-[0.875rem] p-5', variantClasses[variant], className)} {...props}>
      {children}
    </div>
  );
}
