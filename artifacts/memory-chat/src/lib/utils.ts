import { twMerge } from 'tailwind-merge';

import { clsx, type ClassValue } from 'clsx';

/**
 * Объединяет условные имена CSS-классов и разрешает конфликты Tailwind-классов.
 * Принимает значения, поддерживаемые clsx; возвращает итоговую строку классов.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
