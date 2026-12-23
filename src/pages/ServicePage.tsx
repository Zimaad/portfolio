import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import Footer from '../components/Footer';
import { projects } from '../data/projects';
import { services } from '../data/services';
import { EMAIL } from '../data/site';
import NotFound from './NotFound';

export default function ServicePage() {
  const { slug } = useParams();
  const service = services.find(item => item.slug === slug);

  useEffect(() => { window.scrollTo(0, 0); }, [slug]);

  if (!service) return <NotFound />;
  const related = projects.filter(project => service.projects.includes(project.slug));

  return (
    <>
      <main id="main-content" className="sub-page">
        <section className="sub-hero">
          <nav className="eyebrow" aria-label="Breadcrumb"><Link to="/">Home</Link> / <span aria-current="page">{service.name}</span></nav>
          <h1>{service.heading}</h1>
          <p className="sub-lead">{service.lead}</p>
          <a className="contact-cta" href={`mailto:${EMAIL}`}>Tell me about your project <span aria-hidden="true">↗</span></a>
        </section>

        <dl className="sub-facts">
          <div><dt className="eyebrow">Starts from</dt><dd>${service.priceFrom.toLocaleString('en-US')}</dd></div>
          <div><dt className="eyebrow">Typical timeline</dt><dd>{service.timeline}</dd></div>
          <div><dt className="eyebrow">Based in</dt><dd>Mumbai, working worldwide</dd></div>
        </dl>

        <section className="sub-block">
          <h2>What you get</h2>
          <ul className="sub-list">
            {service.deliverables.map(item => <li key={item}>{item}</li>)}
          </ul>
        </section>

        {service.sections.map(section => (
          <section key={section.title} className="sub-block">
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </section>
        ))}

        <section className="sub-block">
          <h2>Related work</h2>
          <ul className="sub-links">
            {related.map(project => (
              <li key={project.slug}>
                <Link to={`/project/${project.slug}`}>{project.title}: {project.tagline}</Link>
                <p>{project.description}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="sub-block">
          <h2>Common questions</h2>
          <div className="sub-faqs">
            {service.faqs.map(faq => (
              <div key={faq.question}><h3>{faq.question}</h3><p>{faq.answer}</p></div>
            ))}
          </div>
        </section>

        <section className="sub-block">
          <h2>Other services</h2>
          <ul className="sub-links">
            {services.filter(item => item !== service).map(item => (
              <li key={item.slug}><Link to={`/services/${item.slug}`}>{item.name}</Link></li>
            ))}
          </ul>
        </section>
      </main>
      <Footer />
    </>
  );
}
