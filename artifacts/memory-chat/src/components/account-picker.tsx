import * as Select from "@radix-ui/react-select";
import { ChevronDown } from "lucide-react";

type Props = {
  disabled?: boolean;
  label: string;
  value: string;
  options: Record<string, string>;
  onChange: (value: string) => void;
};

export function AccountPicker({ label, value, options, onChange, disabled }: Props) {
  // Radix reserves the empty string for clearing the selection.
  return (
    <Select.Root
      disabled={disabled}
      value={value || "all"}
      onValueChange={(key) =>
        onChange(key === "all" && "" in options ? "" : key)
      }
    >
      <Select.Trigger
        className="account-picker"
        aria-label={label}
        onPointerEnter={event =>
          event.currentTarget.toggleAttribute("data-mouse", event.pointerType === "mouse")
        }
        onPointerLeave={event => event.currentTarget.removeAttribute("data-mouse")}
      >
        <Select.Value />
        <Select.Icon asChild>
          <ChevronDown size={16} aria-hidden="true" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={5}
          collisionPadding={10}
          align="start"
          className="account-options"
        >
          <Select.Viewport>
            {Object.entries(options).map(([key, title]) => (
              <Select.Item
                key={key}
                value={key || "all"}
                className="account-option"
              >
                <Select.ItemText>{title}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
