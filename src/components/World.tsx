import { useEffect, useRef, useState } from 'react';
import type { World as WorldInstance } from '../world/engine';
import { loadProgress, measureStages, stageAt } from '../world/journey';

// With reduced motion the camera never flies: each section gets one fixed view.
const STILLS = [0, 1.6, 3.15, 3.6, 5, 5.5, 6.5, 7.5, 8.6];

/** The fixed 3D backdrop. Reads the page's data-stage markers and flies the camera to match. */
export default function World() {
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    const host = container.current!;
    const page = document.getElementById('main-content')!;
    const controller = new AbortController();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let world: WorldInstance | null = null;
    let stops = measureStages(page);

    const sync = (jump = false) => {
      const stage = stageAt(stops, window.scrollY);
      world?.setStage(still ? STILLS[Math.min(STILLS.length - 1, Math.floor(stage))] : stage, jump);
    };
    const onScroll = () => sync();
    const measure = () => { stops = measureStages(page); sync(); };
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', onScroll, { passive: true });

    loadProgress.set(0);
    // three.js is large, so it loads separately and never delays the text
    import('../world/engine')
      .then(({ createWorld }) => createWorld(host, { still, onReady: () => setState('ready') }, controller.signal))
      .then(created => { world = created; measure(); sync(true); })
      .catch(error => {
        if (controller.signal.aborted) return;
        console.warn('3D background unavailable, showing a still image instead.', error);
        loadProgress.set(1);
        setState('failed');
      });

    return () => {
      controller.abort();
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return <div ref={container} className={`world world-${state}`} aria-hidden="true" />;
}
