import {
  portraitConfig as config,
  sampleCloud,
  seededRandom,
  noise,
  type Dot,
} from "./portrait-cloud";
import { useLayoutEffect, useRef } from "react";
import { useTheme } from "../theme/useTheme";

type Wave = { x: number; y: number; time: number; reach: number };
// A short compression front followed by two weaker, widening ripples.
function displacement(distance: number, front: number, width: number) {
  const t = (front - distance) / width;
  if (t < -1 || t > 4) return 0;
  const peak = Math.max(0, 1 - Math.abs(t));
  const trough = Math.max(0, 1 - Math.abs(t - 1.35));
  const tail = Math.max(0, 1 - Math.abs(t - 2.7));
  return peak * peak - 0.48 * trough * trough + 0.16 * tail * tail;
}

type Cloud = { dots: Dot[]; hitMask: Uint8Array };

export function PortraitParticles({ onFailure }: { onFailure: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const sourcePixels = useRef<ImageData | null>(null);
  // Component lifetime only. Retain at most one cloud per theme for the current grid.
  const clouds = useRef(new Map<string, Cloud>());
  const assembled = useRef(false);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const image = canvas.parentElement?.querySelector("img");
    const hero = canvas.closest<HTMLElement>(".home-hero");
    const context = canvas.getContext("2d");
    if (!image || !hero || !context) {
      onFailure();
      return;
    }
    let disposed = false;
    const heading = hero.querySelector("h1");
    const mouse = matchMedia("(hover: hover) and (pointer: fine)");
    let gazeX = 0,
      gazeY = 0,
      restingX = 0,
      restingY = 0;
    let tracking = false;
    let yaw = 0,
      pitch = 0,
      aimX = 0,
      aimY = 0;
    const ctx = context;
    const portrait = image;
    let source = portrait;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const light = theme === "light";
    const coarse = matchMedia("(pointer: coarse)").matches;
    const grid = Math.floor(
      Math.sqrt(coarse ? config.maxPoints.mobile : config.maxPoints.desktop),
    );
    // Reserve space outside the silhouette for the initial scatter.
    const size = grid * 4;
    const inset = grid / 2;
    canvas.width = canvas.height = size;
    const pixels = ctx.createImageData(size, size);
    const output = new Uint32Array(pixels.data.buffer);
    let dots: Dot[] = [];
    let hitMask: Uint8Array;
    const field = document.createElement("canvas");
    field.className = "particle-field";
    field.setAttribute("aria-hidden", "true");
    const background = field.getContext("2d");
    // A repeatable layout keeps the same grain when switching back to a theme.
    const random = seededRandom();
    const dust = Array.from({ length: grid * 14 }, () => ({
      x: random(),
      y: random(),
      depth: random(),
    }));
    hero.prepend(field);
    // Sample once per theme. Each particle keeps its own source colour and home position.
    function sample() {
      if (!source.complete || !source.naturalWidth || dots.length) return;
      if (sourcePixels.current?.width !== grid) {
        const buffer = document.createElement("canvas");
        buffer.width = buffer.height = grid;
        const sampler = buffer.getContext("2d", { willReadFrequently: true });
        if (!sampler) return onFailure();
        try {
          sampler.drawImage(source, 0, 0, grid, grid);
          sourcePixels.current = sampler.getImageData(0, 0, grid, grid);
        } catch {
          return onFailure();
        }
        clouds.current.clear();
      }
      const cached = clouds.current.get(theme);
      if (cached) {
        ({ dots, hitMask } = cached);
        // Pointer displacement is the only mutable state on a dot.
        for (const dot of dots) dot.u = dot.v = 0;
      } else {
        hitMask = new Uint8Array(grid * grid);
        dots = sampleCloud(sourcePixels.current, hitMask, light);
        if (!dots.length) return onFailure();
        clouds.current.set(theme, { dots, hitMask });
      }
      canvas.dataset.points = String(dots.length);
    }
    let visible = assembled.current;
    let frame = 0;
    let last = 0;
    let start = 0;
    let hovering = false;
    const duration = 1450;
    const waves: Wave[] = [];
    const cursor = { x: 0, y: 0, radius: 0 };
    let lastMove = 0;
    let originX = 0,
      originY = 0,
      scale = 1;
    function measure() {
      const rect = canvas.getBoundingClientRect();
      const bounds = field.getBoundingClientRect();
      originX = rect.left - bounds.left;
      originY = rect.top - bounds.top;
      scale = size / (rect.width || 1);
      if (field.width !== Math.round(bounds.width))
        field.width = Math.round(bounds.width);
      if (field.height !== Math.round(bounds.height))
        field.height = Math.round(bounds.height);
      // The stacked title pulls the irises down into the eyelids on touch screens.
      // Keep the source gaze in the light engraving for this layout.
      const stacked = hero && getComputedStyle(hero).flexDirection === "column";
      if (light && stacked && !mouse.matches) {
        restingX = restingY = 0;
      } else if (heading) {
        const title = heading.getBoundingClientRect();
        const dx =
          title.left + title.width / 2 - (rect.left + rect.width * 0.405);
        const dy =
          title.top + title.height / 2 - (rect.top + rect.height * 0.411);
        const distance = Math.hypot(dx, dy) || 1;
        restingX = dx / distance;
        restingY = dy / distance;
      }
      cursor.radius = config.cursor * 29 * scale;
    }
    let lastField = 0;
    function drawField(now: number) {
      lastField = now;
      if (!background) return;
      background.clearRect(0, 0, field.width, field.height);
      background.fillStyle = theme === "dark" ? "#82caff" : "#1656ae";
      for (const dot of dust) {
        const x = dot.x * field.width,
          y = dot.y * field.height;
        const phase = now * 0.12 + dot.depth * 65536;
        let px = x + noise[phase & 65535] * 8;
        let py = y + noise[(phase + 23111) & 65535] * 8;
        for (const wave of waves) {
          const vx = x - wave.x,
            vy = y - wave.y;
          const distance = Math.sqrt(vx * vx + vy * vy) || 1;
          const age = (now - wave.time) / duration;
          const amplitude =
            displacement(distance, age * wave.reach, 55 + age * 45) * (1 - age);
          px += (vx / distance) * amplitude * 32;
          py += (vy / distance) * amplitude * 32;
        }
        background.globalAlpha = 0.09 * dot.depth;
        background.fillRect(px, py, 1, 1);
      }
    }
    function draw(now: number) {
      if (disposed) return;
      if (!motion.matches) frame = requestAnimationFrame(draw);
      const active = !assembled.current || now - lastMove < 650 || waves.length;
      if (last && now - last < (active ? 15 : 30)) return;
      const dt = Math.min(60, now - last);
      last = now;
      if (!start) start = now;
      const elapsed = now - start;
      const updating = waves.length > 0 || now - lastField > 70;
      while (waves.length && now - waves[0].time >= duration) waves.shift();
      if (updating || !canvas.hasAttribute("data-ready")) drawField(now);
      const pulses = waves.map((wave) => {
        const age = (now - wave.time) / duration;
        const front = age * wave.reach * scale;
        const width = (55 + age * 45) * scale;
        return {
          x: (wave.x - originX) * scale,
          y: (wave.y - originY) * scale,
          front,
          width,
          // displacement is zero outside this annulus.
          inner: Math.max(0, front - 4 * width) ** 2,
          outer: (front + width) ** 2,
          amplitude: (1 - age) ** 1.6 * size * 0.054,
        };
      });
      output.fill(0);
      const progress =
        motion.matches || assembled.current ? 1 : Math.min(1, elapsed / 1650);
      if (progress === 1) assembled.current = true;
      const release = Math.exp(-dt / 105),
        pull = 1 - Math.exp(-dt / 39);
      const eyeFollow = 1 - Math.exp(-dt / 58);
      gazeX += ((tracking ? aimX : restingX) - gazeX) * eyeFollow;
      gazeY += ((tracking ? aimY : restingY) - gazeY) * eyeFollow;
      const follow = 1 - Math.exp(-dt / 180);
      // Peak nose depth is about 0.30 portrait widths. Limit its full sweep to 25 × 10 CSS px.
      const turn =
        config.cursor * Math.min(0.105, (12.5 * scale) / (0.3 * grid * 3));
      yaw += (aimX * turn - yaw) * follow;
      pitch += (aimY * turn * 0.4 - pitch) * follow;
      const sy = Math.sin(yaw),
        cy = Math.cos(yaw);
      const sp = Math.sin(pitch),
        cp = Math.cos(pitch);
      const radius = cursor.radius;
      const time = now * 0.256 * config.speed;
      const turning = Math.abs(yaw) + Math.abs(pitch) > 0.0001;
      const radiusSquared = radius * radius;
      for (const dot of dots) {
        const { x, y, color, depth, dx, dy } = dot;
        // y >= 0 and depth <= 1, so scatter vanishes after assembly.
        const loose =
          progress === 1
            ? 0
            : Math.max(
                0,
                1 - progress * 1.65 + (1 - y / size) * 0.45 + depth * 0.2,
              );
        const scatter = loose * loose * 0.52;
        const travel = (1 - dot.iris * 0.85) * dot.drift;
        const phase = dot.phase + time * dot.speed;
        let px = inset + x + dx * scatter + noise[phase & 65535] * travel;
        let py =
          inset +
          y +
          dy * scatter +
          noise[(phase * 1.13 + 23741) & 65535] * travel;
        if (dot.iris) {
          px += dot.iris * gazeX * grid * 0.034;
          py += dot.iris * gazeY * grid * 0.015;
        }
        if (dot.joint && turning) {
          // Rotate about the head centre, blending to fixed shoulders at the neck.
          const rx = x - 0.48 * grid * 3,
            ry = y - 0.42 * grid * 3;
          const rz = cy * dot.z - sy * rx;
          px += dot.joint * ((cy - 1) * rx + sy * dot.z);
          py += dot.joint * ((cp - 1) * ry + sp * rz);
        }
        const vx = px - cursor.x,
          vy = py - cursor.y;
        const squared = hovering ? vx * vx + vy * vy : Infinity;
        if (squared < radiusSquared) {
          const distance = Math.sqrt(squared) || 1;
          const force =
            ((1 - distance / radius) ** 2 * radius * (0.04 + depth * 0.21)) /
            distance;
          dot.u += ((vx - vy * 0.48) * force - dot.u) * pull;
          dot.v += ((vy + vx * 0.48) * force - dot.v) * pull;
        } else if (dot.u || dot.v) {
          dot.u *= release;
          dot.v *= release;
        }
        px += dot.u;
        py += dot.v;
        for (let k = 0; k < pulses.length; k++) {
          const pulse = pulses[k];
          const ax = px - pulse.x,
            ay = py - pulse.y;
          const d2 = ax * ax + ay * ay;
          if (d2 > pulse.outer || (d2 && d2 < pulse.inner)) continue;
          const distance = Math.sqrt(d2) || 1;
          const force =
            (displacement(distance, pulse.front, pulse.width) *
              pulse.amplitude *
              0.82) /
            distance;
          px += ax * force;
          py += ay * force;
        }
        const ix = Math.round(px),
          iy = Math.round(py);
        const radiusPx = dot.radius * (loose > 0.28 ? 0.65 : 1);
        const footprint = Math.ceil(radiusPx);
        if (
          ix < footprint ||
          iy < footprint ||
          ix >= size - footprint ||
          iy >= size - footprint
        )
          continue;
        // Smooth round edges across one pixel, regardless of particle diameter.
        const weight = (radiusPx + 0.5 + config.glow) ** 2;
        const opacity = (color >>> 24) / (2 * radiusPx);
        const rgb = color & 0xffffff;
        for (let row = -footprint; row <= footprint; row++) {
          const d = iy + row - py;
          const coverage = weight - d * d;
          if (coverage <= 0) continue;
          const offset = (iy + row) * size + ix;
          for (let col = -footprint; col <= footprint; col++) {
            const delta = ix + col - px;
            const alpha = Math.min(
              color >>> 24,
              (coverage - delta * delta) * opacity,
            );
            const index = offset + col;
            if (alpha > output[index] >>> 24)
              output[index] = rgb | (alpha << 24);
          }
        }
      }
      ctx.putImageData(pixels, 0, 0);
      if (!canvas.hasAttribute("data-ready"))
        canvas.setAttribute("data-ready", theme);
    }
    function sync() {
      if (disposed) return;
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      if (decoded && visible && !document.hidden) {
        sample();
        if (dots.length) draw(performance.now());
      }
    }
    function move(event: PointerEvent) {
      if (event.pointerType === "touch" || motion.matches) return;
      const rect = canvas.getBoundingClientRect();
      cursor.x = (event.clientX - rect.left) * scale;
      cursor.y = (event.clientY - rect.top) * scale;
      if (mouse.matches && event.pointerType === "mouse") {
        tracking = true;
        aimX = (2 * event.clientX) / window.innerWidth - 1;
        aimY = (2 * event.clientY) / window.innerHeight - 1;
      }
      hovering = true;
      lastMove = performance.now();
    }
    function leave() {
      hovering = false;
      tracking = false;
      aimX = aimY = 0;
    }
    function nearPortrait(event: MouseEvent) {
      if (!dots.length) return false;
      const rect = portrait.getBoundingClientRect();
      const ratio = grid / rect.width;
      const x = (event.clientX - rect.left) * ratio;
      const y = (event.clientY - rect.top) * ratio;
      const margin = 24 * ratio;
      for (
        let row = Math.max(0, Math.ceil(y - margin));
        row <= Math.min(grid - 1, y + margin);
        row++
      ) {
        const span = Math.sqrt(margin ** 2 - (row - y) ** 2);
        for (
          let col = Math.max(0, Math.ceil(x - span));
          col <= Math.min(grid - 1, x + span);
          col++
        ) {
          if (hitMask[row * grid + col]) return true;
        }
      }
      return false;
    }
    function startWave(event: MouseEvent) {
      if (
        motion.matches ||
        !(event.target instanceof Element) ||
        event.target.closest("a, button, dialog") ||
        window.getSelection()?.toString() ||
        !nearPortrait(event)
      )
        return;
      const bounds = field.getBoundingClientRect();
      const x = event.clientX - bounds.left,
        y = event.clientY - bounds.top;
      const reach = Math.hypot(
        Math.max(x, bounds.width - x),
        Math.max(y, bounds.height - y),
      );
      if (waves.length === 3) waves.shift();
      waves.push({ x, y, time: performance.now(), reach });
    }
    const resize = new ResizeObserver(measure);
    resize.observe(hero);
    if (heading) resize.observe(heading);
    resize.observe(canvas);
    measure();
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    // React can mount the image before the browser selects its source.
    // Wait for decoding, including cached loads, before sampling any pixels.
    let decoded = false;
    async function prepare() {
      try {
        await portrait.decode();
      } catch {
        if (disposed) return;
        try {
          const backup = await import("../assets/gauss-portrait.webp?inline");
          if (disposed) return;
          // A failed img can still reject decode() while Firefox switches sources.
          const fallback = new Image();
          await new Promise<void>((resolve, reject) => {
            fallback.onload = () => resolve();
            fallback.onerror = reject;
            fallback.src = backup.default;
          });
          source = fallback;
        } catch {
          if (!disposed) onFailure();
          return;
        }
      }
      if (!disposed) {
        decoded = true;
        sync();
      }
    }
    void prepare();
    observer.observe(hero);
    if (visible) sync();
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("blur", leave);
    mouse.addEventListener("change", leave);
    hero.addEventListener("pointermove", move);
    hero.addEventListener("pointerleave", leave);
    hero.addEventListener("click", startWave);
    return () => {
      disposed = true;
      canvas.removeAttribute("data-ready");
      resize.disconnect();
      field.remove();
      observer.disconnect();
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("blur", leave);
      mouse.removeEventListener("change", leave);
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", leave);
      hero.removeEventListener("click", startWave);
    };
  }, [theme, onFailure]);
  return <canvas className="portrait-particles" ref={ref} aria-hidden="true" />;
}
