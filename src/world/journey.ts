/**
 * The flight, in "stages". Scroll position is mapped to a single number `t`, and every
 * camera move, crossfade and dimming curve in the world is keyed against it.
 *
 *   0 → 1  hero: night side of Earth, sunset ahead on the limb
 *   1 → 2  about: low orbit, chasing the sunset
 *   2 → 3  plunge: through the clouds, out above the city
 *   3 → 4  services: gliding down over the skyline to the tower with one floor lit
 *   4 → 5  arrival: an arc in towards the tower, over the terrace and through the glass
 *   5 → 8  work, process, faq: holding one steady view of the penthouse
 *   8 → 9  contact: the same view, brighter
 */
export const LAST_STAGE = 9;

type Key = readonly [t: number, value: number];

/** Monotone cubic interpolation: passes through every key smoothly and never overshoots. */
export function track(...keys: Key[]) {
  const n = keys.length;
  const slope: number[] = [];
  const tangent: number[] = [];
  for (let i = 0; i < n - 1; i++) slope.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  for (let i = 0; i < n; i++) {
    if (i === 0) tangent.push(slope[0] ?? 0);
    else if (i === n - 1) tangent.push(0);
    else {
      const a = slope[i - 1];
      const b = slope[i];
      tangent.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
    }
  }
  return (t: number) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (t > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0];
    const s = (t - keys[i][0]) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * keys[i][1] + (s3 - 2 * s2 + s) * h * tangent[i]
      + (-2 * s3 + 3 * s2) * keys[i + 1][1] + (s3 - s2) * h * tangent[i + 1];
  };
}

export const smoothstep = (a: number, b: number, x: number) => {
  const s = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return s * s * (3 - 2 * s);
};

/** Elements marked with data-stage="n" cover stage n → n + 1. */
export function measureStages(root: HTMLElement) {
  const half = window.innerHeight / 2;
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const stops = [...root.querySelectorAll<HTMLElement>('[data-stage]')].map(element => ({
    stage: Number(element.dataset.stage),
    y: Math.min(max, Math.max(0, element.getBoundingClientRect().top + window.scrollY - half)),
  }));
  stops.push({ stage: LAST_STAGE, y: max });
  return stops;
}

export function stageAt(stops: ReturnType<typeof measureStages>, scroll: number) {
  for (let i = stops.length - 2; i >= 0; i--) {
    const from = stops[i];
    const to = stops[i + 1];
    if (scroll >= from.y || i === 0) {
      const share = to.y > from.y ? (scroll - from.y) / (to.y - from.y) : 1;
      return from.stage + (to.stage - from.stage) * Math.min(1, Math.max(0, share));
    }
  }
  return 0;
}

/* ── Status shared with the rest of the page ─────────── */


function createSignal<T>(initial: T) {
  let value = initial;
  const listeners = new Set<(value: T) => void>();
  return {
    get: () => value,
    set(next: T) {
      if (next === value) return;
      value = next;
      listeners.forEach(listener => listener(next));
    },
    subscribe(listener: (value: T) => void) {
      listeners.add(listener);
      listener(value);
      return () => { listeners.delete(listener); };
    },
  };
}

/** 0 → 1 while textures and shaders load. Stays at 1 once the world can be shown (or has failed). */
export const loadProgress = createSignal(0);
/** Flips to true when the page is ready for the opening move towards Earth. */
export const revealed = createSignal(false);
