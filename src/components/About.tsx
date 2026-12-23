import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useReveal } from '../hooks/useReveal';

const statement = 'I turn ambitious ideas into thoughtful digital experiences.';

export default function About() {
  const revealRef = useReveal();
  const statementRef = useRef<HTMLHeadingElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo('.statement-word', { opacity: 0.22 }, {
        opacity: 1, stagger: 0.12, ease: 'none',
        scrollTrigger: { trigger: statementRef.current, start: 'top 80%', end: 'bottom 45%', scrub: 0.4 },
      });
    });
    return () => mm.revert();
  }, { scope: statementRef });

  return (
    <section id="about" data-stage="1" className="section-shell about-section" ref={revealRef}>
      <div className="section-topline"><p className="eyebrow">01 / A little about me</p><span className="eyebrow">Ideas into reality</span></div>
      <h2 ref={statementRef} className="about-statement" aria-label={statement}>
        {statement.split(' ').map((word, i) => <span key={i} className={`statement-word ${i > 5 ? 'italic' : ''}`} aria-hidden="true">{word} </span>)}
      </h2>
      <div className="about-detail reveal">
        <p className="eyebrow">Developer by craft.<br />Problem solver by nature.</p>
        <div>
          <p>You have the idea. I bring it to life. From custom web apps and AI-powered tools to websites that make a lasting impression, I handle the entire build so you can focus on what comes next.</p>
          <p className="about-studio">Alongside my freelance work, I co-founded <a className="studio-link" href="https://www.zimx.in" target="_blank" rel="noopener noreferrer"><strong>Zimx Solutions LLP</strong> <span aria-hidden="true">↗</span></a>, a software studio building custom web platforms and AI-driven products. Same standards. Bigger possibilities.</p>
        </div>
      </div>
      <div className="about-stats reveal">
        {[['3+', 'Years building'], ['15+', 'Projects shipped'], ['100%', 'On-time delivery'], ['∞', 'Commitment to craft']].map(([value, label]) => (
          <div key={label}><span className="stat-value">{value}</span><span className="eyebrow">{label}</span></div>
        ))}
      </div>
    </section>
  );
}
