import { useCallback, useEffect, useRef } from 'react';

const FRAME_COUNT = 120;
const frameUrl = (index: number) => `/ezgif-frame-${String(index + 1).padStart(3, '0')}.webp`;

/** Decode a sparse preview first, then fill nearby frames with bounded concurrency. */
export function useFrameSequence() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frame = useRef({ value: 0 });
  const frames = useRef(new Map<number, ImageBitmap>());
  const lastDraw = useRef('');

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !context || !frames.current.size) return;
    const position = Math.max(0, Math.min(FRAME_COUNT - 1, frame.current.value));
    const lower = Math.floor(position);
    const upper = Math.min(lower + 1, FRAME_COUNT - 1);
    let index = lower;
    if (!frames.current.has(index)) {
      index = [...frames.current.keys()].reduce((a, b) => Math.abs(a - position) < Math.abs(b - position) ? a : b);
    }
    const first = frames.current.get(index)!;
    const second = index === lower ? frames.current.get(upper) : undefined;
    const blend = second ? Math.round((position - lower) * 30) / 30 : 0;
    const key = `${index}:${second ? upper : index}:${blend}:${canvas.width}:${canvas.height}`;
    if (lastDraw.current === key) return;
    lastDraw.current = key;
    const paint = (image: ImageBitmap) => {
      const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      context.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    };
    context.globalAlpha = 1;
    paint(first);
    if (second && blend > 0) {
      context.globalAlpha = blend;
      paint(second);
      context.globalAlpha = 1;
    }
    canvas.style.opacity = '1';
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controller = new AbortController();
    const cache = frames.current;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const width = window.innerWidth < 768 ? 640 : 960;
    let cancelled = false;
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5, 1440 / Math.max(1, canvas.clientWidth));
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      lastDraw.current = '';
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    const queue = Array.from({ length: FRAME_COUNT }, (_, i) => i);
    const load = async () => {
      while (queue.length && !cancelled) {
        if (media.matches) return;
        queue.sort((a, b) => {
          const rank = (i: number) => (i % 10 === 0 || i === 119 ? -1000 : 0) + Math.abs(i - frame.current.value);
          return rank(a) - rank(b);
        });
        const index = queue.shift()!;
        try {
          const response = await fetch(frameUrl(index), { signal: controller.signal });
          if (!response.ok) continue;
          const bitmap = await createImageBitmap(await response.blob(), { resizeWidth: width, resizeQuality: 'medium' });
          if (cancelled) { bitmap.close(); return; }
          cache.set(index, bitmap);
          draw();
        } catch {
          // Keep the poster/nearest decoded frame when an individual asset fails.
        }
      }
    };
    const start = () => { if (!media.matches) void Promise.all(Array.from({ length: 4 }, load)); };
    start();
    media.addEventListener('change', start);
    return () => {
      cancelled = true;
      controller.abort();
      observer.disconnect();
      media.removeEventListener('change', start);
      cache.forEach(bitmap => bitmap.close());
      cache.clear();
      lastDraw.current = '';
    };
  }, [draw]);

  return { canvasRef, frame, draw };
}
