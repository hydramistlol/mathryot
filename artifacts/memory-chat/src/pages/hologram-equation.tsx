import { useEffect, useRef } from "react";
import { useTheme } from "../theme/useTheme";

const unit = 48;
const padding = 96;

export function HologramEquation({ text }: { text: string }) {
  const { theme } = useTheme();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const label = canvas.parentElement!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let disposed = false;

    function start() {
      cancelAnimationFrame(frame);
      const animation = label.getAnimations()[0];
      if (!animation || !ctx) return;
      const style = getComputedStyle(label);
      const font = `600 ${unit}px ${style.fontFamily}`;
      ctx.font = font;
      const width = Math.ceil(ctx.measureText(text).width);
      canvas.width = width + padding * 2;
      canvas.height = unit + padding * 2;
      canvas.style.width = canvas.width / unit + "em";
      ctx.font = font;
      ctx.fillStyle = style.color;
      ctx.textBaseline = "middle";
      ctx.fillText(text, padding, padding + unit / 2);
      // Each dot starts on an actual stroke and detaches at its own time.
      const pixels = ctx.getImageData(padding, padding, width, unit).data;
      const dots: { x: number; y: number; delay: number; dx: number; dy: number }[] = [];
      for (let y = 0; y < unit; y += 3) {
        for (let x = 0; x < width; x += 3) {
          if (pixels[(y * width + x) * 4 + 3] < 75) continue;
          dots.push({
            x: x + padding, y: y + padding,
            delay: .22 + .075 * (1 - x / width) + Math.random() * .045,
            dx: (Math.random() - .5) * 160, dy: 15 - Math.random() * 105,
          });
        }
      }
      ctx.globalCompositeOperation = "destination-out";
      for (let y = padding; y < padding + unit; y += 6) ctx.fillRect(padding, y, width, 1);
      ctx.globalCompositeOperation = "source-over";

      const tick = () => {
        const phase = animation.effect?.getComputedTiming().progress;
        if (phase == null) return;
        if (phase >= .22 && phase < .45) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          for (const dot of dots) {
            const t = Math.max(0, (phase - dot.delay) / (.45 - dot.delay));
            const radius = 1.85 - t * 1.2;
            ctx.globalAlpha = Math.min(1, (1 - t) * 2);
            ctx.beginPath();
            ctx.arc(dot.x + dot.dx * t, dot.y + dot.dy * t, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (phase >= .45) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          return;
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    label.addEventListener("animationstart", start);
    label.addEventListener("animationiteration", start);
    document.fonts.ready.then(() => { if (!disposed) start(); });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      label.removeEventListener("animationstart", start);
      label.removeEventListener("animationiteration", start);
    };
  }, [text, theme]);
  return <span><canvas ref={ref} />{text}</span>;
}
