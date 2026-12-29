import { Check } from "lucide-react";

export function CheckMark({ compact = false }: { compact?: boolean }) {
  return <Check size={compact ? 13 : 16} strokeWidth={compact ? 3.5 : 3} aria-hidden="true" />;
}
