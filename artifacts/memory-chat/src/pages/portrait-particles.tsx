import { useLayoutEffect, useRef } from "react";
import { useTheme } from "../theme/useTheme";

type Wave = { x: number; y: number; time: number; reach: number };
type Dot = { x: number; y: number; color: number; depth: number; path: number; dx: number; dy: number; u: number; v: number };

// A short compression front followed by two weaker, widening ripples.
function displacement(distance: number, front: number, width: number) {
  const t = (front - distance) / width;
  if (t < -1 || t > 4) return 0;
  const peak = Math.max(0, 1 - Math.abs(t));
  const trough = Math.max(0, 1 - Math.abs(t - 1.35));
  const tail = Math.max(0, 1 - Math.abs(t - 2.7));
  return peak * peak - .48 * trough * trough + .16 * tail * tail;
}

export function PortraitParticles() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const assembled = useRef(false);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const image = canvas.parentElement?.querySelector<HTMLImageElement>(`img.gauss-${theme}`);
    const mask = canvas.parentElement?.querySelector<HTMLImageElement>("img.gauss-light");
    const hero = canvas.closest<HTMLElement>(".home-hero");
    const context = canvas.getContext("2d");
    if (!image || !mask || !hero) return;
    if (!context) {
      const ready = () => canvas.setAttribute("data-assembled", "");
      if (image.naturalWidth) ready();
      image.addEventListener("load", ready);
      return () => {
        image.removeEventListener("load", ready);
        canvas.removeAttribute("data-assembled");
      };
    }
    const ctx = context;
    const portrait = image;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const light = theme === "light";
    const coarse = matchMedia("(pointer: coarse)").matches;
    const grid = coarse ? 210 : 348;
    // Share a bank of angled paths so the per-frame trig cost stays independent of dot count.
    const paths = 512;
    const motionX = new Float32Array(paths);
    const motionY = new Float32Array(paths);
    // Reserve space outside the silhouette for the initial scatter.
    const size = grid * 4;
    const inset = grid / 2;
    canvas.width = canvas.height = size;
    const pixels = ctx.createImageData(size, size);
    const output = new Uint32Array(pixels.data.buffer);
    const dots: Dot[] = [];
    const hitMask = new Uint8Array(grid * grid);
    const field = document.createElement("canvas");
    field.className = "particle-field";
    field.setAttribute("aria-hidden", "true");
    const background = field.getContext("2d");
    // A repeatable layout keeps the same grain when switching back to a theme.
    let seed = 1777;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const dust = Array.from({ length: grid * 14 }, () => ({
      x: random(), y: random(), depth: random(),
    }));
    hero.prepend(field);
    // Sample once per theme. Each particle keeps its own source colour and home position.
    function sample() {
      if (!image?.naturalWidth || !mask?.naturalWidth || dots.length || motion.matches) return;
      // The transparent portrait defines the same silhouette and point positions in both themes.
      ctx.drawImage(mask, 0, 0, grid, grid);
      const silhouette = ctx.getImageData(0, 0, grid, grid).data;
      ctx.clearRect(0, 0, grid, grid);
      ctx.drawImage(image, 0, 0, grid, grid);
      const source = ctx.getImageData(0, 0, grid, grid);
      const colors = new Uint32Array(source.data.buffer);
      ctx.clearRect(0, 0, size, size);
      for (let i = 0; i < colors.length; i++) {
        const alpha = silhouette[i*4+3];
        if (alpha < 24) continue;
        // Ignore scattered dust and the transparent fade above the caption.
        if (alpha >= 128 && i < grid * grid * .91) hitMask[i] = 1;
        const edge = alpha < 180;
        const depth = random();
        const angle = random() * Math.PI * 2;
        const spread = Math.sqrt(random()) * size * .48;
        if (light) {
          // Diagonal engraving strokes, sampled once rather than on each frame.
          const tone = (i % grid + Math.floor(i / grid)) % 3 === 0 ? .76 : .98;
          for (let channel = 0; channel < 3; channel++) source.data[i*4+channel] *= tone;
        }
        const dx = Math.cos(angle) * spread, dy = Math.sin(angle) * spread;
        const dot = {
          x: (i % grid + random()) * 3,
          y: (Math.floor(i / grid) + random()) * 3,
          color: colors[i], depth, path: Math.floor(random() * paths),
          dx, dy, u: 0, v: 0,
        };
        dots.push(dot);
        if (edge && random() < .12) {
          dots.push({ ...dot, depth: 1, x: dot.x + dx * .09, y: dot.y + dy * .09 });
        }
      }
    }
    let visible = assembled.current;
    let frame = 0;
    let last = 0;
    let start = 0;
    let hovering = false;
    let hoverStrength = 0;
    const duration = 1450;
    const waves: Wave[] = [];
    const cursor = { x: 0, y: 0, radius: 0 };
    let lastMove = 0;
    let originX = 0, originY = 0, scale = 1;
    function measure() {
      const rect = canvas.getBoundingClientRect();
      const bounds = field.getBoundingClientRect();
      originX = rect.left - bounds.left;
      originY = rect.top - bounds.top;
      scale = size / (rect.width || 1);
      if (field.width !== Math.round(bounds.width)) field.width = Math.round(bounds.width);
      if (field.height !== Math.round(bounds.height)) field.height = Math.round(bounds.height);
      cursor.radius = 47 * scale;
    }
    let lastField = 0;
    function drawField(now: number) {
      lastField = now;
      if (!background) return;
      background.clearRect(0, 0, field.width, field.height);
      background.fillStyle = theme === "dark" ? "#82caff" : "#1656ae";
      for (const dot of dust) {
        const x = dot.x * field.width, y = dot.y * field.height;
        const path = Math.floor(dot.depth * paths);
        let px = x + motionX[path] * 8, py = y + motionY[path] * 8;
        for (const wave of waves) {
          const vx = x - wave.x, vy = y - wave.y;
          const distance = Math.sqrt(vx * vx + vy * vy) || 1;
          const age = (now - wave.time) / duration;
          const amplitude = displacement(distance, age * wave.reach, 55 + age * 45) * (1 - age);
          px += vx / distance * amplitude * 32;
          py += vy / distance * amplitude * 32;
        }
        background.globalAlpha = .09 * dot.depth;
        background.fillRect(px, py, 1, 1);
      }
    }
    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      const active = !assembled.current || now - lastMove < 650 || waves.length;
      if (now - last < (active ? 15 : 30)) return;
      const dt = Math.min(60, now - last);
      last = now;
      if (!start) start = now;
      const elapsed = now - start;
      for (let i = 0; i < paths; i++) {
        const phase = i * 2.4 + now * (.0008 + (i % 13) * .00009);
        const along = Math.sin(phase), across = .38 * Math.cos(phase * 1.29);
        const angle = i * 1.73;
        motionX[i] = along * Math.cos(angle) - across * Math.sin(angle);
        motionY[i] = along * Math.sin(angle) + across * Math.cos(angle);
      }
      const updating = waves.length > 0 || now - lastField > 70;
      while (waves.length && now - waves[0].time >= duration) waves.shift();
      if (updating || !canvas.hasAttribute("data-ready")) drawField(now);
      const pulses = waves.map(wave => {
        const age = (now - wave.time) / duration;
        return {
          x: (wave.x - originX) * scale, y: (wave.y - originY) * scale,
          front: age * wave.reach * scale, width: (55 + age * 45) * scale,
          amplitude: (1 - age) ** 1.6 * size * .054,
        };
      });
      output.fill(0);
      const progress = assembled.current ? 1 : Math.min(1, elapsed / 1650);
      if (progress === 1) assembled.current = true;
      const release = Math.exp(-dt / 105), pull = 1 - Math.exp(-dt / 39);
      const radius = cursor.radius;
      for (const dot of dots) {
        const { x, y, color, depth, dx, dy } = dot;
        const loose = Math.max(0, 1 - progress * 1.65 + (1 - y / size) * .45 + depth * .2);
        const scatter = loose * loose * .52;
        const travel = size * (.0012 + .0035 * depth + .014 * depth ** 16);
        let px = inset + x + dx * scatter + motionX[dot.path] * travel;
        let py = inset + y + dy * scatter + motionY[dot.path] * travel;
        const vx = px - cursor.x, vy = py - cursor.y;
        const squared = vx * vx + vy * vy;
        if (hovering && squared < radius * radius) {
          const distance = Math.sqrt(squared) || 1;
          const force = (1 - distance / radius) ** 2 * radius * (.25 + depth * .65) / distance;
          dot.u += ((vx - vy * .48) * force - dot.u) * pull;
          dot.v += ((vy + vx * .48) * force - dot.v) * pull;
        } else {
          dot.u *= release;
          dot.v *= release;
        }
        px += dot.u;
        py += dot.v;
        for (let k = 0; k < pulses.length; k++) {
          const pulse = pulses[k];
          const ax = px - pulse.x, ay = py - pulse.y;
          const distance = Math.sqrt(ax * ax + ay * ay) || 1;
          const force = displacement(distance, pulse.front, pulse.width) * pulse.amplitude * .82 / distance;
          px += ax * force;
          py += ay * force;
        }
        const ix = Math.round(px), iy = Math.round(py);
        if (ix < 1 || iy < 1 || ix >= size - 1 || iy >= size - 1) continue;
        // Soft subpixel edges avoid snapping a whole dot on/off as it crosses a pixel.
        const weight = (loose > .28 ? .95 : 3.05 - depth * 1.05);
        const rgb = color & 0xffffff;
        const opacity = color >>> 24;
        for (let row = -1; row <= 1; row++) {
          const d = iy + row - py;
          const coverage = weight - d * d;
          const offset = (iy + row) * size + ix;
          for (let col = -1; col <= 1; col++) {
            const delta = ix + col - px;
            const alpha = Math.min(1, coverage - delta * delta) * opacity;
            const index = offset + col;
            if (alpha > (output[index] >>> 24)) output[index] = rgb | (alpha << 24);
          }
        }
      }
      ctx.putImageData(pixels, 0, 0);
      if (light) {
        // Fade in sharp source detail only behind the assembled particles.
        const detail = Math.min(.79, Math.max(0, progress - .45) * 2);
        if (portrait.style.getPropertyValue("--detail") !== String(detail)) {
          portrait.style.setProperty("--detail", String(detail));
        }
        const target = hovering ? 1 : 0;
        if (hovering || hoverStrength > 0) {
          hoverStrength += (target - hoverStrength) * (hovering ? pull : 1 - release);
          if (hoverStrength < .005) hoverStrength = 0;
          const cx = (cursor.x - inset) / (grid * 3) * 100;
          const cy = (cursor.y - inset) / (grid * 3) * 100;
          portrait.style.setProperty("--gap", `radial-gradient(circle at ${cx}% ${cy}%, transparent ${hoverStrength*15}px, black ${hoverStrength*38}px)`);
        }
      }
      if (!canvas.hasAttribute("data-ready")) canvas.setAttribute("data-ready", theme);
      if (assembled.current && !canvas.hasAttribute("data-assembled")) canvas.setAttribute("data-assembled", "");
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (visible && !motion.matches && !document.hidden) {
        sample();
        if (dots.length) draw(performance.now());
      } else if (motion.matches) {
        canvas.removeAttribute("data-ready");
        canvas.toggleAttribute("data-assembled", portrait.naturalWidth > 0);
      }
    }
    function move(event: PointerEvent) {
      if (event.pointerType === "touch" || motion.matches) return;
      const rect = canvas.getBoundingClientRect();
      cursor.x = (event.clientX - rect.left) * scale;
      cursor.y = (event.clientY - rect.top) * scale;
      hovering = true;
      lastMove = performance.now();
    }
    function leave() { hovering = false; }
    function nearPortrait(event: MouseEvent) {
      const rect = portrait.getBoundingClientRect();
      const ratio = grid / rect.width;
      const x = (event.clientX - rect.left) * ratio;
      const y = (event.clientY - rect.top) * ratio;
      const margin = 24 * ratio;
      for (let row = Math.max(0, Math.ceil(y - margin)); row <= Math.min(grid - 1, y + margin); row++) {
        const span = Math.sqrt(margin ** 2 - (row - y) ** 2);
        for (let col = Math.max(0, Math.ceil(x - span)); col <= Math.min(grid - 1, x + span); col++) {
          if (hitMask[row * grid + col]) return true;
        }
      }
      return false;
    }
    function startWave(event: MouseEvent) {
      if (motion.matches || !(event.target instanceof Element)
        || event.target.closest("a, button, dialog") || window.getSelection()?.toString()
        || !nearPortrait(event)) return;
      const bounds = field.getBoundingClientRect();
      const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
      const reach = Math.hypot(Math.max(x, bounds.width - x), Math.max(y, bounds.height - y));
      if (waves.length === 3) waves.shift();
      waves.push({ x, y, time: performance.now(), reach });
    }
    const resize = new ResizeObserver(measure);
    resize.observe(hero);
    resize.observe(canvas);
    measure();
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    image.addEventListener("load", sync);
    mask.addEventListener("load", sync);
    observer.observe(hero);
    if (visible) sync();
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    hero.addEventListener("pointermove", move);
    hero.addEventListener("pointerleave", leave);
    hero.addEventListener("click", startWave);
    return () => {
      canvas.removeAttribute("data-assembled");
      portrait.style.removeProperty("--detail");
      portrait.style.removeProperty("--gap");
      image.removeEventListener("load", sync);
      mask.removeEventListener("load", sync);
      canvas.removeAttribute("data-ready");
      resize.disconnect();
      field.remove();
      observer.disconnect();
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", leave);
      hero.removeEventListener("click", startWave);
    };
  }, [theme]);
  return <canvas className="portrait-particles" ref={ref} aria-hidden="true" />;
}
