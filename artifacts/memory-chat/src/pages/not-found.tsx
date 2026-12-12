import ThemeToggle from "../components/theme-toggle";
import { Card, CardContent } from '@/components/ui/card';
import { AlertCircle } from 'lucide-react';

/**
 * Показывает резервный экран для неизвестного маршрута.
 * Аргументы не нужны; возвращает сообщение 404 внутри общей карточки интерфейса.
 */
export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center theme-fallback">
      <div className="theme-fallback-toggle"><ThemeToggle /></div>
      <Card className="w-full max-w-md mx-4 theme-fallback-card">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-2">
            <AlertCircle className="h-8 w-8 theme-fallback-icon" />
            <h1 className="text-2xl font-bold">
              404 Page Not Found
            </h1>
          </div>

          <p className="mt-4 text-sm theme-fallback-copy">
            Did you forget to add the page to the router?
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
