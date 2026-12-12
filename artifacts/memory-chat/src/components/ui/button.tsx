import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:bg-bg-surface disabled:text-text-secondary disabled:border-border-subtle [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        save: 'border border-transparent bg-save-bg text-save-text font-semibold shadow-sm enabled:hover:bg-save-hover enabled:active:bg-save-active',
        primary: 'border border-action-border bg-action-bg text-action-text enabled:hover:bg-action-hover enabled:active:bg-action-active',
        default: 'border border-action-border bg-action-bg text-action-text enabled:hover:bg-action-hover enabled:active:bg-action-active',
        danger: 'border border-transparent bg-danger-fill text-text-on-solid hover:bg-danger-fill-hover active:bg-danger-fill-active',
        destructive: 'border border-transparent bg-danger-fill text-text-on-solid hover:bg-danger-fill-hover active:bg-danger-fill-active',
        outline: 'border border-border-default bg-transparent text-text-primary hover:bg-bg-subtle',
        secondary: 'border border-border-default bg-bg-surface text-text-primary hover:bg-bg-subtle active:bg-bg-elevated',
        ghost: 'border border-transparent text-text-primary hover:bg-bg-subtle',
        link: 'text-accent underline-offset-4 hover:underline',
      },
      size: {
        // @replit changed sizes
        default: 'min-h-9 px-4 py-2',
        sm: 'min-h-8 rounded-md px-3 text-xs',
        lg: 'min-h-10 rounded-md px-8',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
