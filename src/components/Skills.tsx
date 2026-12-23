import { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';

const steps = [
  { number: '01', title: 'First, we talk.', label: 'Discovery', description: 'Your idea, your goals, your timeline. We work out what matters, what is possible, and the smartest way to get there.' },
  { number: '02', title: 'Then, we shape it.', label: 'Design', description: 'From the first wireframe to the final interaction, we give your idea a clear form. You see the vision before the build begins.' },
  { number: '03', title: 'Now, we build.', label: 'Development', description: 'Thoughtful engineering with modern technology. Regular updates, real progress, and a product built to go the distance.' },
  { number: '04', title: 'Ready for the world.', label: 'Launch & support', description: 'Tested, refined, and ready to launch. I stay involved after it goes live, making sure everything keeps working as it should.' },
];

export default function Skills() {
  const ref = useRef<HTMLElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add('(min-width: 900px) and (prefers-reduced-motion: no-preference)', () => {
      gsap.utils.toArray<HTMLElement>('.process-step', ref.current).forEach(step => {
        gsap.fromTo(step, { opacity: 0.32 }, {
          opacity: 1, ease: 'none',
          scrollTrigger: { trigger: step, start: 'top 85%', end: 'top 55%', scrub: 0.35 },
        });
        gsap.fromTo(step.querySelector('.process-line'), { scaleX: 0 }, {
          scaleX: 1, ease: 'none',
          scrollTrigger: { trigger: step, start: 'top 75%', end: 'bottom 50%', scrub: 0.35 },
        });
      });
    });
    return () => mm.revert();
  }, { scope: ref });
  return (
    <section id="process" data-stage="5" ref={ref} className="section-shell process-section">
      <div className="process-layout">
        <div className="process-heading">
          <p className="eyebrow">04 / The process</p>
          <h2>Good things<br />take <em>shape.</em></h2>
          <p>A clear path from the first conversation to the final detail.</p>
          <a href="#contact" className="text-link">Let's start with hello <span aria-hidden="true">↗</span></a>
        </div>
        <div className="process-steps">
          {steps.map(step => (
            <article key={step.number} className="process-step">
              <div className="process-rule"><span className="process-line" /></div>
              <div className="process-step-label"><span className="eyebrow">{step.label}</span><span className="process-number">{step.number}</span></div>
              <h3>{step.title}</h3><p>{step.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
