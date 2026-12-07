import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import "./_fitted-equation.css";

/**
 * Вписывает выражение целиком в доступную ширину без переноса и обрезки.
 * Принимает разметку примера; возвращает строку с пропорциональным масштабом.
 * Повторно измеряет строку после смены задания, загрузки шрифта и поворота экрана.
 */
export default function FittedEquation({ children }: { children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ scale: 1, height: 0 });

  useLayoutEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const measure = () => {
      const width = content.offsetWidth;
      if (!width || !container.clientWidth) return;
      // Небольшой запас по краям сохраняет видимыми контур фокуса и крайние цифры.
      const scale = Math.min(1, Math.max(1, container.clientWidth - 8) / width);
      // Высота строки не зависит от масштаба: новое задание не сдвигает соседние блоки.
      const height = content.offsetHeight;
      setLayout((previous) =>
        previous.scale === scale && previous.height === height
          ? previous
          : { scale, height },
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(content);
    return () => observer.disconnect();
  }, [children]);

  return (
    <div
      className="fitted-equation"
      ref={containerRef}
      style={{ height: layout.height || undefined }}
    >
      <div
        className="fitted-equation-content"
        ref={contentRef}
        style={{ transform: `translate(-50%, -50%) scale(${layout.scale})` }}
      >
        {children}
      </div>
    </div>
  );
}
