import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type CardVariant = 'default' | 'elevated' | 'interactive';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  children: ReactNode;
}

const variantClasses: Record<CardVariant, string> = {
  default: 'border border-line-subtle bg-canvas',
  elevated: 'border border-line-subtle bg-elevated shadow-elevated',
  interactive:
    'border border-line-subtle bg-canvas transition-all duration-150 hover:border-line-strong hover:shadow-xs',
};

export function Card({ variant = 'default', className, children, ...props }: CardProps) {
  return (
    <div className={cn('rounded-lg p-5', variantClasses[variant], className)} {...props}>
      {children}
    </div>
  );
}
