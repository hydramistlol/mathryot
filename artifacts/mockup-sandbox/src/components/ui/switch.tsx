import * as React from 'react';
import * as SwitchPrimitives from '@radix-ui/react-switch';
import { cn } from '@/lib/utils';

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      'peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-border-default bg-bg-elevated px-[3px] transition-colors disabled:cursor-not-allowed disabled:opacity-70 enabled:hover:bg-accent-subtle-hover data-[state=checked]:bg-switch-on data-[state=checked]:enabled:hover:bg-switch-on-hover motion-reduce:transition-none',
      className,
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className="pointer-events-none block size-4 rounded-full bg-switch-thumb ring-1 ring-border-default shadow-[0_1px_2px_var(--color-shadow)] transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-text-on-solid data-[state=checked]:ring-0 motion-reduce:transition-none"
    />
  </SwitchPrimitives.Root>
));
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
