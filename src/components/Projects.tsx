import { Link } from 'react-router-dom';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { projects } from '../data/projects';
import { useReveal } from '../hooks/useReveal';

export default function Projects() {
  const ref = useReveal();
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      gsap.utils.toArray<HTMLElement>('.work-image', ref.current).forEach(image => {
        gsap.fromTo(image, { yPercent: -5 }, {
          yPercent: 5, ease: 'none',
          scrollTrigger: { trigger: image.parentElement, start: 'top bottom', end: 'bottom top', scrub: 0.5 },
        });
      });
    });
    return () => mm.revert();
  }, { scope: ref });

  return (
    <section id="projects" data-stage="3" ref={ref} className="section-shell work-section">
      <div className="section-topline"><p className="eyebrow">03 / Selected work</p><span className="eyebrow">A few things I've put into the world</span></div>
      <div className="section-heading reveal"><h2>Ideas made <em>real.</em></h2><a className="text-link" href="https://github.com/Zimaad" target="_blank" rel="noopener noreferrer">More on GitHub <span aria-hidden="true">↗</span></a></div>
      <div className="work-list">
        {projects.map((project, i) => (
          <article key={project.slug} className={`work-row work-row-${i + 1}`}>
            <Link to={`/project/${project.slug}`} className="work-visual" aria-label={`Explore ${project.title} case study`}>
              <img className="work-image" src={project.image} alt={`${project.title}, ${project.tagline}`} loading="lazy" decoding="async" />
              <div className="work-image-shade" />
              <span className="work-number eyebrow">0{i + 1} / {project.year}</span>
              <span className="work-image-title">{project.title}<small>{project.clientType}</small></span>
              <span className="work-open" aria-hidden="true">↗</span>
            </Link>
            <div className="work-copy reveal">
              <p className="eyebrow">{project.clientType}</p>
              <h3><Link to={`/project/${project.slug}`}>{project.title}</Link></h3>
              <p className="work-description">{project.description}</p>
              <p className="work-stack eyebrow">{project.techStack}</p>
              {project.results && <p className="work-result"><span aria-hidden="true">↗</span>{project.results}</p>}
              <div className="work-links">
                <Link className="text-link" to={`/project/${project.slug}`}>View case study <span aria-hidden="true">↗</span></Link>
                {project.liveUrl && <a className="eyebrow" href={project.liveUrl} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${project.title} live site`}>Live site ↗</a>}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
