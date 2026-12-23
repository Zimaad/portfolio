import { Link } from 'react-router-dom';
import { useReveal } from '../hooks/useReveal';

const services = [
  {
    icon: 'devices',
    title: 'Custom Web Applications',
    link: '/services/software-development',
    description: 'Full-stack apps tailored to your business, from dashboards and marketplaces to SaaS platforms. Built with React, Next.js, and scalable backends.',
    tech: ['React / Next.js', 'Node.js / Python', 'Firebase / MongoDB', 'REST & GraphQL APIs'],
  },
  {
    icon: 'smart_toy',
    title: 'AI-Powered Tools',
    link: '/services/ai-development',
    description: 'Chatbots, autonomous agents, data analysis tools, and AI integrations that give your business a genuine edge over the competition.',
    tech: ['LangChain / LangGraph', 'OpenAI / Gemini', 'Custom AI Agents', 'Data Pipelines'],
  },
  {
    icon: 'web',
    title: 'Websites & Landing Pages',
    link: '/services/website-design',
    description: 'Premium, high-converting websites that look stunning and rank on Google. SEO-optimized, mobile-first, and built to impress.',
    tech: ['Responsive Design', 'SEO Optimization', 'Performance Tuning', 'Analytics Setup'],
  },
  {
    icon: 'settings_suggest',
    title: 'Automation & Integration',
    link: '/services/ai-development',
    description: 'Connect your tools, automate repetitive workflows, and streamline operations. Stop wasting hours on tasks a machine can do in seconds.',
    tech: ['Workflow Automation', 'API Integrations', 'Payment Systems', 'Cloud Deployment'],
  },
];

export default function Experience() {
  const revealRef = useReveal();

  return (
    <section id="services" data-stage="2" ref={revealRef} className="section-shell services-section">
      <div className="max-w-screen-xl mx-auto">
        <div className="mb-20 reveal">
          <p className="geist text-[10px] tracking-[0.2em] text-primary mb-4">02 / SERVICES</p>
          <h2 className="cormorant text-5xl md:text-6xl text-on-surface">Built around your ambition.</h2>
        </div>

        <div className="grid md:grid-cols-2 gap-x-12 gap-y-16">
          {services.map((service, index) => (
            <div
              key={index}
              className="service-item group reveal border-t border-outline-variant/15 pt-8 hover:border-primary/40 transition-colors duration-700"
            >
              <p className="service-index eyebrow">0{index + 1}</p><div className="flex items-start gap-5 mb-5">
                <div className="w-12 h-12 border border-outline-variant/20 flex items-center justify-center group-hover:border-primary/50 group-hover:bg-primary/5 transition-all duration-500">
                  <span aria-hidden="true" className="material-symbols-outlined text-xl text-on-surface-variant group-hover:text-primary transition-colors duration-500">
                    {service.icon}
                  </span>
                </div>
                <div>
                  <h3 className="cormorant text-2xl md:text-3xl text-on-surface group-hover:text-primary transition-colors duration-500">
                    <Link to={service.link}>{service.title}</Link>
                  </h3>
                </div>
              </div>

              <p className="manrope text-on-surface-variant font-light leading-relaxed mb-6 max-w-md">
                {service.description}
              </p>

              <div className="flex flex-wrap gap-2">
                {service.tech.map((t) => (
                  <span
                    key={t}
                    className="geist text-[9px] tracking-[0.12em] text-on-surface-variant uppercase border border-on-surface/20 px-3 py-1.5"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="services-founders reveal">Building a startup? See how I help <Link className="studio-link" to="/services/startup-mvp-development">founders launch their first version</Link>.</p>
      </div>
    </section>
  );
}

