import { useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { loadProgress, revealed } from '../world/journey';

gsap.registerPlugin(ScrollTrigger);

const INTRO_KEY = 'intro-seen';
let introPlayed = false;

// Play the intro once per session, and never for reduced motion or deep links (/#projects).
function shouldPlayIntro() {
  if (introPlayed || window.location.hash) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try { return !sessionStorage.getItem(INTRO_KEY); } catch { return true; }
}

// Never hold the page longer than this, even on a slow connection.
const MAX_WAIT = 9;

const SCROLL_KEYS = [' ', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'];

/** The loading screen. Rendered only in the browser, because the built HTML cannot know whether it should play. */
function IntroLoader() {
  const loaderRef = useRef<HTMLDivElement>(null);
  const percentRef = useRef<HTMLSpanElement>(null);
  const [showLoader, setShowLoader] = useState(shouldPlayIntro);

  /* Intro loader (tracks the real 3D load) → curtain lifts → camera moves in on Earth */
  useGSAP(() => {
    if (!showLoader) { revealed.set(true); return; }
    revealed.set(false);
    // The loader is on screen now, so the cover from index.html can go.
    document.documentElement.classList.remove('intro-cover');
    // Hold the page still while the intro plays (stops Lenis and native scrolling).
    const block = (event: Event) => { event.preventDefault(); event.stopPropagation(); };
    const blockKeys = (event: KeyboardEvent) => { if (SCROLL_KEYS.includes(event.key)) event.preventDefault(); };
    const options = { capture: true, passive: false } as const;
    document.addEventListener('wheel', block, options);
    document.addEventListener('touchmove', block, options);
    document.addEventListener('keydown', blockKeys, true);
    const release = () => {
      document.removeEventListener('wheel', block, options);
      document.removeEventListener('touchmove', block, options);
      document.removeEventListener('keydown', blockKeys, true);
    };
    window.scrollTo(0, 0);

    const lift = gsap.timeline({
      paused: true,
      onComplete: () => {
        introPlayed = true;
        try { sessionStorage.setItem(INTRO_KEY, '1'); } catch { /* storage unavailable */ }
        setShowLoader(false);
      },
    })
      .to('.loader-inner', { yPercent: -40, autoAlpha: 0, duration: 0.45, ease: 'power2.in' })
      .add(() => { revealed.set(true); release(); })
      .to(loaderRef.current, { autoAlpha: 0, duration: 1.1, ease: 'power2.inOut' })
      .from('.hero-intro > *', { y: 40, autoAlpha: 0, duration: 1, stagger: 0.1, ease: 'power3.out' }, '<0.35')
      .from('.hero-bottom', { autoAlpha: 0, duration: 0.6 }, '<0.4');

    gsap.from('.loader-letter', { yPercent: 110, duration: 0.7, stagger: 0.07, ease: 'power3.out' });
    const started = gsap.ticker.time;
    let shown = 0;
    const tick = (time: number, delta: number) => {
      const waited = time - started;
      const goal = waited > MAX_WAIT ? 1 : Math.min(loadProgress.get(), waited / 1.2);
      shown += (goal - shown) * (1 - Math.exp(-delta * 0.008));
      if (shown > 0.995) shown = 1;
      if (percentRef.current) percentRef.current.textContent = `${Math.round(shown * 100)}%`;
      gsap.set('.loader-bar-fill', { scaleX: shown });
      if (shown === 1) { gsap.ticker.remove(tick); lift.play(); }
    };
    gsap.ticker.add(tick);

    return () => { gsap.ticker.remove(tick); release(); };
  }, []);

  if (!showLoader) return null;
  // Portaled to <body> so it sits above the fixed header (main has its own z-index layer).
  return createPortal(
      <div ref={loaderRef} className="intro-loader" aria-hidden="true">
        <div className="loader-inner">
          <p className="loader-name">
            {'ZIMAAD'.split('').map((letter, i) => (
              <span key={i} className="loader-letter-mask"><span className="loader-letter">{letter}</span></span>
            ))}
            <span className="loader-caret">_</span>
          </p>
          <div className="loader-meta">
            <span className="loader-bar"><span className="loader-bar-fill" /></span>
            <span ref={percentRef} className="eyebrow loader-percent">0%</span>
          </div>
        </div>
      </div>,
      document.body,
  );
}

const subscribe = () => () => {};

export default function Hero() {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  const heroRef = useRef<HTMLElement>(null);

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: heroRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.35,
        },
      });
      timeline
        .to('.hero-intro', { y: -70, autoAlpha: 0, duration: 0.18, ease: 'power1.in' }, 0.05)
        .to('.hero-scroll-cue', { opacity: 0, duration: 0.12 }, 0)
        .fromTo('.hero-story', { y: 45, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.16 }, 0.32)
        .to('.hero-story', { y: -45, autoAlpha: 0, duration: 0.13 }, 0.6)
        .fromTo('.hero-outro', { y: 35, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.15 }, 0.78)
        .to({}, { duration: 0.07 }, 0.93);
    });
    return () => mm.revert();
  }, { scope: heroRef });

  return (
    <>
    {inBrowser && <IntroLoader />}
    <section ref={heroRef} className="cinematic-hero" data-stage="0" aria-label="Introduction">
      <div className="hero-frame">
      <div className="hero-intro">
        <h1>
          <span className="hero-name">Zimaad{' '}<span>Azhari<span className="name-period">.</span></span></span>{' '}
          <span className="hero-role eyebrow">Website designer, software developer & startup co-founder in Mumbai</span>
        </h1>
        <div className="hero-description">
          <p>From a spark of an idea<br />to something people <em>use.</em></p>
          <a href="#projects" className="text-link">Explore selected work <span aria-hidden="true">↗</span></a>
        </div>
      </div>
      <div className="hero-story" aria-hidden="true">
        <p className="eyebrow">A little perspective changes everything.</p>
        <p className="story-title">Big ideas.<br /><em>Real-world impact.</em></p>
      </div>
      <div className="hero-outro" aria-hidden="true">
        <p className="eyebrow">Design with intention. Build with purpose.</p>
        <p className="story-title">Let's make<br /><em>what's next.</em></p>
      </div>
      <div className="hero-bottom">
        <a href="#about" className="eyebrow hero-scroll-cue">Scroll to explore <span aria-hidden="true">↓</span></a>
      </div>
      </div>
    </section>
    </>
  );
}
