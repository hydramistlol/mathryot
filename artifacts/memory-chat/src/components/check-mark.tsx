import { Check } from "lucide-react";

export function CheckMark({ compact = false }: { compact?: boolean }) {
  return <Check size={compact ? 13 : 16} strokeWidth={3} aria-hidden="true" />;
}
