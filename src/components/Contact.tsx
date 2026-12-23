import { useReveal } from '../hooks/useReveal';

export default function Contact() {
  const ref = useReveal();
  return (
    <section id="contact" data-stage="8" ref={ref} className="section-shell contact-section">
      <div className="section-topline"><p className="eyebrow">06 / What's next?</p><span className="eyebrow">Your idea starts here</span></div>
      <div className="contact-content reveal">
        <h2>Something in mind?<br /><em>Let's make it happen.</em></h2>
        <div className="contact-bottom">
          <p>Tell me what you're imagining.<br />I'll get back to you within 24 hours.</p>
          <a className="contact-cta" href="mailto:zimaadazhari@gmail.com">Start a conversation <span aria-hidden="true">↗</span></a>
        </div>
        <div className="contact-details"><a href="mailto:zimaadazhari@gmail.com">zimaadazhari@gmail.com</a><a href="https://linkedin.com/in/zimaad" target="_blank" rel="noopener noreferrer">Connect on LinkedIn ↗</a></div>
      </div>
    </section>
  );
}
