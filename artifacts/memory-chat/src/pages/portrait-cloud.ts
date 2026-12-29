export const portraitConfig = {
  // Source sampling budgets before silhouette filtering and edge scatter.
  maxPoints: { desktop: 96100, mobile: 36864 },
  glow: 0.025,
  speed: 0.85,
  amplitude: 2.45,
  edgeSpread: 0.093,
  depth: 1,
  cursor: 1,
};

const hologramProfiles = {
  cinematic: { recovery: 0.34, detail: 0.54, compression: 0.17 },
  balanced: { recovery: 0.63, detail: 0.8, compression: 0.12 },
  detailed: { recovery: 0.94, detail: 1.04, compression: 0.09 },
};
export const darkThemeConfig = {
  ...hologramProfiles.balanced,
  shadow: [4, 55, 66],
  mid: [40, 166, 175],
  highlight: [199, 242, 245],
  spacingJitter: 1,
  opacity: 1,
  gamma: 0.93,
  contrast: 1,
  density: { base: 0.55, range: 0.45, exponent: 0.5 },
  radius: { base: 0.76, range: 0.31, variation: 0.33, rim: 1 },
  tone: { edgeFloor: 0.32, minAlpha: 0.49, rimBase: 0.59, rimRange: 0.39 },
};

const engravingProfiles = {
  soft: {
    gamma: 1.55,
    contrast: 1.08,
    local: 0.32,
    detail: 0.42,
    paper: 0.26,
    opacity: 0.91,
  },
  balanced: {
    gamma: 1.46,
    contrast: 1.23,
    local: 0.56,
    detail: 0.72,
    paper: 0.17,
    opacity: 0.97,
  },
  detailed: {
    gamma: 1.38,
    contrast: 1.36,
    local: 0.8,
    detail: 1,
    paper: 0.11,
    opacity: 1,
  },
};
const engraving = engravingProfiles.balanced;

export const lightThemeConfig = {
  shadow: [15, 29, 47],
  mid: [31, 51, 74],
  highlight: [65, 83, 106],
  spacingJitter: 1,
  ...engraving,
  density: { base: engraving.paper, range: 1 - engraving.paper, exponent: 0.9 },
  radius: { base: 0.86, range: 0.61, variation: 0.09, rim: 0.75 },
  tone: { edgeFloor: 0, minAlpha: 0.8, rimBase: 0.14, rimRange: 0.59 },
};

export function seededRandom() {
  let seed = 1777;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Periodic 1D value noise. Interpolate the lattice once, then sample at each point's own rate.
function makeNoise() {
  const random = seededRandom();
  const knots = Float32Array.from({ length: 256 }, () => random() * 2 - 1);
  return Float32Array.from({ length: 65536 }, (_, i) => {
    const k = i >> 8,
      t = (i & 255) / 256;
    return knots[k] + (knots[(k + 1) & 255] - knots[k]) * t * t * (3 - 2 * t);
  });
}
export const noise = makeNoise();

type Palette = Pick<
  typeof darkThemeConfig,
  "shadow" | "mid" | "highlight" | "opacity"
>;
function tint(palette: Palette, tone: number, alpha: number) {
  const [a, b, t] =
    tone < 0.5
      ? ([palette.shadow, palette.mid, tone * 2] as const)
      : ([palette.mid, palette.highlight, tone * 2 - 1] as const);
  const channel = (i: number) => Math.round(a[i] + (b[i] - a[i]) * t);
  return (
    channel(0) |
    (channel(1) << 8) |
    (channel(2) << 16) |
    (Math.round(alpha * palette.opacity) << 24)
  );
}
export type Dot = {
  radius: number;
  drift: number;
  iris: number;
  z: number;
  joint: number;
  x: number;
  y: number;
  color: number;
  depth: number;
  phase: number;
  speed: number;
  dx: number;
  dy: number;
  u: number;
  v: number;
};

// A shuffled, variable-radius Poisson disk pass. One slot per source pixel;
// distances are measured in canvas pixels (three per source pixel).
function stippleSampler(source: ImageData) {
  const n = source.width,
    count = n * n,
    random = seededRandom();
  const order = new Uint32Array(count),
    luminance = new Float32Array(count);
  const xs = new Float32Array(count),
    ys = new Float32Array(count),
    gaps = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const j = Math.floor(random() * (i + 1));
    order[i] = order[j];
    order[j] = i;
    const k = i * 4;
    luminance[i] =
      (0.2126 * source.data[k] +
        0.7152 * source.data[k + 1] +
        0.0722 * source.data[k + 2]) /
      255;
  }
  // Measure narrow ridges and wider shading separately, excluding the silhouette.
  function detail(i: number) {
    const col = i % n;
    if (col < 4 || col >= n - 4 || i < 4 * n || i >= count - 4 * n) return 0;
    let near = 0,
      far = 0;
    for (const step of [-1, 1, -n, n]) {
      if (source.data[(i + step * 4) * 4 + 3] < 180) return 0;
      near += luminance[i + step];
      far += luminance[i + step * 4];
    }
    const residual = luminance[i] - 0.125 * (near + far);
    return (
      Math.sign(residual) *
      Math.min(0.22, Math.max(0, Math.abs(residual) - 0.025))
    );
  }
  function place(i: number, density: number, precision: number) {
    const col = i % n,
      row = Math.floor(i / n);
    const gap = 2.24 / Math.sqrt(Math.max(0.12, density));
    const span = Math.ceil(gap / 3);
    for (let trial = 0; trial < 4; trial++) {
      // Keep fine marks close to their sampled pixel.
      const x = (col + 0.5 + (random() - 0.5) * (1 - precision * 0.6)) * 3,
        y = (row + 0.5 + (random() - 0.5) * (1 - precision * 0.6)) * 3;
      let clear = true;
      for (
        let r = Math.max(0, row - span);
        clear && r <= Math.min(n - 1, row + span);
        r++
      ) {
        for (
          let c = Math.max(0, col - span);
          c <= Math.min(n - 1, col + span);
          c++
        ) {
          const j = r * n + c;
          if (
            gaps[j] &&
            (xs[j] - x) ** 2 + (ys[j] - y) ** 2 < Math.min(gap, gaps[j]) ** 2
          ) {
            clear = false;
            break;
          }
        }
      }
      if (clear) {
        xs[i] = x;
        ys[i] = y;
        gaps[i] = gap;
        return true;
      }
    }
    return false;
  }
  return { order, detail, place, xs, ys };
}

// Smooth falloff in source coordinates. These weights govern sampling only;
// luminance and highlights always come from the portrait.
function featureWeights(x: number, y: number) {
  function region(cx: number, cy: number, rx: number, ry: number) {
    const t = Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2);
    return t * t * (3 - 2 * t);
  }
  const eyes = Math.max(region(277, 361, 97, 62), region(431, 347, 109, 66));
  const nose = region(345, 451, 87, 94);
  const lips = region(358, 539, 109, 42);
  const focus = Math.max(eyes, 0.68 * nose, 0.82 * lips);
  const skin = Math.max(
    region(343, 251, 146, 101),
    region(449, 436, 102, 79),
    region(265, 432, 58, 77),
  );
  const cap = Math.max(region(483, 85, 301, 88), region(678, 148, 192, 117));
  const hair = Math.max(
    region(183, 352, 58, 162),
    region(588, 393, 85, 195),
    region(718, 419, 69, 117),
  );
  const collar = Math.max(region(265, 665, 130, 38), region(549, 625, 148, 72));
  const bridge = region(336, 410, 35, 51);
  const forehead = region(336, 237, 110, 63);
  const chin = region(357, 634, 87, 42);
  return { focus, skin, cap, hair, collar, bridge, forehead, chin };
}

export function sampleCloud(
  source: ImageData,
  hitMask: Uint8Array,
  light: boolean,
) {
  const config = portraitConfig,
    grid = source.width;
  const palette = light ? lightThemeConfig : darkThemeConfig;
  const dots: Dot[] = [];
  const random = seededRandom();

  const sampler = light ? stippleSampler(source) : null;
  for (let index = 0; index < grid * grid; index++) {
    const i = sampler ? sampler.order[index] : index;
    const alpha = source.data[i * 4 + 3];
    if (alpha < 24) continue;
    // Ignore scattered dust and the transparent fade above the caption.
    if (alpha >= 128 && i < grid * grid * 0.91) hitMask[i] = 1;

    const row = Math.floor(i / grid),
      col = i % grid;
    const edge =
      alpha < 210 ||
      row < 4 ||
      col < 4 ||
      row >= grid - 4 ||
      col >= grid - 4 ||
      [-4, 4, -4 * grid, 4 * grid].some(
        (offset) => source.data[(i + offset) * 4 + 3] < 128,
      );
    const lum =
      (0.2126 * source.data[i * 4] +
        0.7152 * source.data[i * 4 + 1] +
        0.0722 * source.data[i * 4 + 2]) /
      255;
    // Lift separation in the midtones without clipping highlights or deep shadows.
    const value = lum ** palette.gamma;
    const curved =
      value + (palette.contrast - 1) * value * (1 - value) * (4 * value - 2);
    const residual = sampler?.detail(i) ?? 0;
    const precision = (Math.abs(residual) * engraving.detail) / 0.22;
    const tone = Math.max(
      Math.min(1, curved + residual * engraving.local),
      edge ? palette.tone.edgeFloor : 0,
    );
    const ink = light ? 1 - tone : tone;
    const density =
      palette.density.base +
      palette.density.range * ink ** palette.density.exponent;
    // Keep the random sequence independent of theme and density.
    const pick = random(),
      depth = random(),
      angle = random() * Math.PI * 2;
    const spread = Math.sqrt(random()) * grid * 1.92;
    const phase = random() * 65536,
      speed = 0.45 + random() * 0.85;
    const jitter = palette.spacingJitter;
    const x = (col + random() * jitter + (1 - jitter) * 0.5) * 3,
      y = (row + random() * jitter + (1 - jitter) * 0.5) * 3;
    const fadeT = light
      ? Math.max(0, Math.min(1, (row / grid - 0.73) / 0.265))
      : 0;
    const fade = 1 - fadeT * fadeT * (3 - 2 * fadeT);
    let focus = 0,
      skin = 0,
      hair = 0,
      collar = 0,
      bridge = 0,
      forehead = 0,
      chin = 0,
      cap = 0;
    let refinedTone = tone;
    if (sampler) {
      // Always run the original pass to preserve its random stream and spacing.
      if (pick > Math.sqrt(fade)) continue;
      const accepted = sampler.place(
        i,
        (density + precision * 0.45 * ink) * fade,
        precision,
      );
      if (!edge && row < grid * 0.74) {
        ({ focus, skin, cap, hair, collar, bridge, forehead, chin } =
          featureWeights(
            ((col + 0.5) * 960) / grid,
            ((row + 0.5) * 960) / grid,
          ));
      }
      if (!accepted && pick >= focus * (0.24 + 0.68 * ink)) continue;
      if (!accepted) {
        sampler.xs[i] = 3 * col + 1.5 + 0.64 * Math.cos(angle);
        sampler.ys[i] = 3 * row + 1.5 + 0.64 * Math.sin(angle);
      }
      // Recover bright threads on the cap and retain specular points inside the eyes.
      // Only lift illuminated fabric ridges; preserve the surrounding dark weave.
      const ridge = (cap * 3.65 + collar * 1.12) * Math.max(0, residual);
      const strand = hair * residual * 1.18;
      refinedTone = Math.min(
        1,
        Math.max(
          0,
          tone +
            ridge +
            strand +
            focus * (0.32 * residual + 0.22 * tone * (1 - tone)),
        ),
      );
    } else {
      const weights = featureWeights(
        ((col + 0.5) * 960) / grid,
        ((row + 0.5) * 960) / grid,
      );
      const features = weights.focus;
      // Redirect a small part of the sampling budget from broad surfaces to facial details.
      if (pick > density - 0.014 + features * 0.28) continue;
      const profile = darkThemeConfig;
      const fabric = Math.max(
        weights.cap,
        weights.collar,
        weights.hair,
        row / grid > 0.68 ? 0.6 : 0,
      );
      let ridge = 0;
      if (!edge) {
        const green = source.data[i * 4 + 1];
        const neighbors =
          (source.data[(i - 2) * 4 + 1] +
            source.data[(i + 2) * 4 + 1] +
            source.data[(i - 2 * grid) * 4 + 1] +
            source.data[(i + 2 * grid) * 4 + 1]) *
          0.25;
        ridge = Math.min(0.21, Math.max(-0.14, (green - neighbors) / 255));
      }
      // Lift intermediate values, preserving the black point and small specular glints.
      const recovery =
        profile.recovery *
        tone *
        (1 - tone) ** 3 *
        (0.55 + fabric + weights.chin + 0.5 * features);
      const relief =
        profile.detail * (features * ridge + fabric * Math.max(0, ridge) * 1.8);
      const shoulder =
        profile.compression *
        tone ** 4 *
        (1 + weights.forehead) *
        (1 - features);
      refinedTone = Math.min(
        1,
        Math.max(0, tone + recovery + relief - shoulder),
      );
      focus = features;
    }

    const shade = light ? 1 - refinedTone : refinedTone;
    const highlight = skin * tone * tone;
    const radius =
      (palette.radius.base +
        palette.radius.range * shade +
        palette.radius.variation * depth) *
      (1 - 0.15 * precision) *
      (1 -
        0.13 * focus -
        0.1 * highlight -
        (1.55 * cap + 0.28 * collar) * Math.max(0, residual) -
        0.08 * hair * precision -
        0.06 * bridge * tone);
    const drift =
      config.amplitude *
      (0.28 + 0.84 * depth) *
      (edge ? 1.5 : 1) *
      (1 - 0.65 * focus - 0.34 * highlight);
    const localAlpha =
      1 -
      0.16 * bridge * tone -
      0.25 * forehead * tone ** 2 -
      0.18 * chin * ink;
    const color = tint(
      palette,
      refinedTone,
      alpha *
        localAlpha *
        Math.sqrt(fade) *
        (palette.tone.minAlpha + (1 - palette.tone.minAlpha) * shade) *
        (1 - 0.24 * highlight - (light ? 0.7 * focus * refinedTone ** 3 : 0)),
    );
    const dx = Math.cos(angle) * spread,
      dy = Math.sin(angle) * spread;
    // Approximate cranial volume with a raised nose and recessed eye sockets.
    const nx = (i % grid) / grid,
      ny = Math.floor(i / grid) / grid;
    const bump = (cx: number, cy: number, rx: number, ry: number) =>
      Math.exp(-(((nx - cx) / rx) ** 2 + ((ny - cy) / ry) ** 2));
    const skull =
      0.25 *
      Math.sqrt(
        Math.max(0, 1 - ((nx - 0.47) / 0.41) ** 2 - ((ny - 0.35) / 0.43) ** 2),
      );
    const relief =
      skull +
      0.085 * bump(0.34, 0.48, 0.06, 0.085) -
      0.024 * (bump(0.29, 0.39, 0.06, 0.04) + bump(0.45, 0.38, 0.07, 0.04));
    const joint = Math.max(0, Math.min(1, (0.76 - ny) / 0.13));
    // Iris centres in the 960px portrait. Taper motion towards the eyelids.
    const ex = nx * 960 - (nx < 0.37 ? 281 : 436);
    const ey = ny * 960 - (nx < 0.37 ? 373 : 359);
    const iris = Math.max(0, 1 - (ex / 34) ** 2 - (ey / 18) ** 2);
    const dot = {
      iris: iris * iris * (3 - 2 * iris),
      z: (relief + (depth - 0.5) * 0.032) * grid * 3 * config.depth,
      joint: joint * joint * (3 - 2 * joint),
      radius,
      drift,
      x: sampler
        ? sampler.xs[i] + focus * 0.24 * (3 * col + 1.5 - sampler.xs[i])
        : x + focus * 0.58 * (col * 3 + 1.5 - x),
      y: sampler
        ? sampler.ys[i] + focus * 0.24 * (3 * row + 1.5 - sampler.ys[i])
        : y + focus * 0.58 * (row * 3 + 1.5 - y),
      color,
      depth,
      phase,
      speed,
      dx,
      dy,
      u: 0,
      v: 0,
    };
    dots.push(dot);
    // Outer grains share the silhouette's rotation but travel independently.
    // Use existing random values so a theme change does not reshuffle the cloud.
    if (edge && depth > (light ? 0.68 : 0.24) && alpha > 120) {
      const reach = grid * 3 * config.edgeSpread * depth;
      const rimTone = palette.tone.rimBase + tone * palette.tone.rimRange;
      dots.push({
        ...dot,
        radius: palette.radius.rim * (0.81 + 0.48 * pick),
        drift: reach,
        phase: phase + 19037,
        speed: speed * 0.42,
        z: dot.z + reach * 0.6,
        color: tint(palette, rimTone, alpha * fade * (0.53 + 0.43 * pick)),
      });
    }
  }
  return dots;
}
