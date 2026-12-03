import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";

export interface DropdownOption {
  value: string;
  label: string;
}

// Radix items cannot use "" as a value, so an empty selection (e.g. "All categories") is mapped to a sentinel.
const EMPTY = "__empty__";

interface DropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

/** Dark and gold dropdown that replaces the native <select>. Keyboard, screen-reader and touch friendly (Radix Select). */
export function Dropdown({
  value,
  onChange,
  options,
  placeholder = "Select an option",
  ariaLabel,
  disabled,
  className = "",
}: DropdownProps) {
  return (
    <SelectPrimitive.Root
      value={value === "" ? EMPTY : value}
      onValueChange={(next: string) => onChange(next === EMPTY ? "" : next)}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className={`group flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black px-3 py-2.5 text-left text-sm text-white outline-none transition hover:border-zinc-600 focus-visible:border-[#d4af37] focus-visible:ring-2 focus-visible:ring-[#d4af37]/30 data-[state=open]:border-[#d4af37] data-[placeholder]:text-zinc-500 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500 transition group-data-[state=open]:rotate-180 group-data-[state=open]:text-[#d4af37]" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          className="z-[80] max-h-[min(20rem,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] min-w-[10rem] overflow-y-auto rounded-xl border border-zinc-800 bg-[#0e0e0e] p-1.5 text-white shadow-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
        >
          <SelectPrimitive.Viewport>
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value || EMPTY}
                value={option.value === "" ? EMPTY : option.value}
                className="relative flex min-h-10 cursor-pointer select-none items-center rounded-lg py-2 pl-3 pr-9 text-sm text-zinc-300 outline-none transition data-[highlighted]:bg-zinc-800 data-[highlighted]:text-white data-[state=checked]:font-medium data-[state=checked]:text-[#d4af37]"
              >
                <SelectPrimitive.ItemText>
                  {option.label}
                </SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-3">
                  <Check className="h-4 w-4" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
