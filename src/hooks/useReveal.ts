import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function useReveal() {
  const containerRef = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const elements = gsap.utils.toArray<HTMLElement>('.reveal', containerRef.current);
      elements.forEach(element => {
        gsap.fromTo(element, { autoAlpha: 0, y: 32 }, {
          autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out',
          scrollTrigger: { trigger: element, start: 'top 92%', once: true },
        });
      });
    });
    return () => mm.revert();
  }, { scope: containerRef });
  return containerRef;
}
