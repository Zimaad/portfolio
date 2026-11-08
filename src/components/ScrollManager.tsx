import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger);

export default function ScrollManager() {
  const { pathname } = useLocation();
  const progressRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let lenis: Lenis | undefined;
    const tick = (time: number) => lenis?.raf(time * 1000);
    const setup = () => {
      lenis?.destroy();
      lenis = undefined;
      gsap.ticker.remove(tick);
      if (!media.matches) {
        lenis = new Lenis({ lerp: 0.1, smoothWheel: true, syncTouch: false, anchors: { offset: -88 }, autoRaf: false });
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add(tick);
      }
      ScrollTrigger.refresh();
    };
    setup();
    media.addEventListener('change', setup);
    const pageProgress = ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate: self => { if (progressRef.current) progressRef.current.style.transform = `scaleX(${self.progress})`; },
    });
    // Keep anchor measurements current after fonts and expanding content settle.
    let refreshFrame = 0;
    let disposed = false;
    const refresh = () => {
      cancelAnimationFrame(refreshFrame);
      refreshFrame = requestAnimationFrame(() => { lenis?.resize(); ScrollTrigger.refresh(); });
    };
    const resize = new ResizeObserver(refresh);
    resize.observe(document.getElementById('root')!);
    const goToHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id ? document.getElementById(id) : null;
      if (target) {
        if (lenis) lenis.scrollTo(target, { immediate: true, offset: -88 });
        else target.scrollIntoView();
      }
    };
    void document.fonts.ready.then(() => { if (!disposed) { ScrollTrigger.refresh(); goToHash(); } });
    const navigate = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
      if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || url.pathname !== location.pathname || !url.hash) return;
      const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (!target) return;
      // Focus the destination after a keyboard-activated skip/navigation link.
      if (event.detail === 0) {
        target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      }
    };
    document.addEventListener('click', navigate);
    return () => {
      disposed = true;
      cancelAnimationFrame(refreshFrame);
      resize.disconnect();
      pageProgress.kill();
      media.removeEventListener('change', setup);
      document.removeEventListener('click', navigate);
      gsap.ticker.remove(tick);
      lenis?.destroy();
    };
  }, [pathname]);
  return <div ref={progressRef} className="page-progress" aria-hidden="true" />;
}
