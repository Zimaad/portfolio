import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useFrameSequence } from '../hooks/useFrameSequence';

gsap.registerPlugin(ScrollTrigger);

const INTRO_KEY = 'intro-seen';
let introPlayed = false;

// Play the intro once per session, and never for reduced motion or deep links (/#projects).
function shouldPlayIntro() {
  if (introPlayed || window.location.hash) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try { return !sessionStorage.getItem(INTRO_KEY); } catch { return true; }
}

const SCROLL_KEYS = [' ', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'];

export default function Hero() {
  const heroRef = useRef<HTMLElement>(null);
  const loaderRef = useRef<HTMLDivElement>(null);
  const percentRef = useRef<HTMLSpanElement>(null);
  const [showLoader, setShowLoader] = useState(shouldPlayIntro);
  const { canvasRef, frame, draw } = useFrameSequence();

  /* Intro loader → curtain lifts → hero animates in */
  useGSAP(() => {
    if (!showLoader) return;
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

    const counter = { value: 0 };
    gsap.timeline({
      onComplete: () => {
        release();
        introPlayed = true;
        try { sessionStorage.setItem(INTRO_KEY, '1'); } catch { /* storage unavailable */ }
        setShowLoader(false);
      },
    })
      .from('.loader-letter', { yPercent: 110, duration: 0.7, stagger: 0.07, ease: 'power3.out' })
      .to(counter, {
        value: 100, duration: 1.3, ease: 'power2.inOut',
        onUpdate: () => { if (percentRef.current) percentRef.current.textContent = `${Math.round(counter.value)}%`; },
      }, 0.1)
      .to('.loader-bar-fill', { scaleX: 1, duration: 1.3, ease: 'power2.inOut' }, 0.1)
      .to('.loader-inner', { yPercent: -40, autoAlpha: 0, duration: 0.45, ease: 'power2.in' }, '+=0.15')
      .to(loaderRef.current, { yPercent: -100, duration: 0.9, ease: 'power4.inOut' }, '-=0.15')
      .from('.portal-stage', { scale: 0.4, autoAlpha: 0, transformOrigin: '51% 46%', duration: 1.3, ease: 'power3.out' }, '-=0.45')
      .from('.hero-intro > *', { y: 40, autoAlpha: 0, duration: 0.9, stagger: 0.08, ease: 'power3.out' }, '<0.1')
      .from('.hero-bottom', { autoAlpha: 0, duration: 0.6 }, '<0.4');

    return release;
  }, []);

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: heroRef.current,
          start: 'top top',
          end: () => `+=${window.innerHeight * (window.innerWidth < 768 ? 2.1 : 2.8)}`,
          pin: true,
          scrub: 0.35,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });
      timeline
        .to(frame.current, { value: 119, duration: 1, ease: 'none', onUpdate: draw }, 0)
        .to('.hero-intro', { y: -70, autoAlpha: 0, duration: 0.19, ease: 'power1.in' }, 0.04)
        .to('.portal-window', { clipPath: 'circle(85% at 51% 46%)', xPercent: 0, duration: 0.58, ease: 'power2.inOut' }, 0)
        .fromTo('.hero-story', { y: 45, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.16 }, 0.32)
        .to('.hero-story', { y: -45, autoAlpha: 0, duration: 0.13 }, 0.65)
        .fromTo('.hero-outro', { y: 35, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.15 }, 0.78)
        .to('.hero-shade', { opacity: 0.8, duration: 0.25 }, 0.75)
        .to('.hero-scroll-cue', { opacity: 0, duration: 0.12 }, 0);
    });
    return () => mm.revert();
  }, { scope: heroRef });

  return (
    <>
    {/* Portaled to <body> so it sits above the fixed header (main has its own z-index layer). */}
    {showLoader && createPortal(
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
    )}
    <section ref={heroRef} className="cinematic-hero" aria-label="Introduction">
      <div className="portal-stage" aria-hidden="true">
        <div className="portal-window">
          <img src="/ezgif-frame-001.webp" alt="" className="portal-poster" fetchPriority="high" />
          <canvas ref={canvasRef} />
        </div>
      </div>
      <div className="hero-shade" aria-hidden="true" />
      <div className="hero-intro">
        <h1 className="hero-name">Zimaad<span>Azhari<span className="name-period">.</span></span></h1>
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
        <a href="#about" className="eyebrow skip-intro">Skip intro <span aria-hidden="true">↗</span></a>
      </div>
    </section>
    </>
  );
}
