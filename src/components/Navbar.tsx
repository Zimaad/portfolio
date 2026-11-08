import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

const items = [
  { label: 'About', id: 'about' },
  { label: 'Work', id: 'projects' },
  { label: 'Services', id: 'services' },
  { label: 'Process', id: 'process' },
];

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setIsOpen(false); menuButton.current?.focus(); }
      if (event.key === 'Tab') {
        const links = header.current?.querySelectorAll<HTMLElement>('button, .mobile-nav a');
        if (!links?.length) return;
        const first = links[0];
        const last = links[links.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    const desktop = window.matchMedia('(min-width: 768px)');
    const onResize = () => { if (desktop.matches) setIsOpen(false); };
    desktop.addEventListener('change', onResize);
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onResize);
    };
  }, [isOpen]);

  return (
    <header ref={header} className={`site-header ${isOpen ? 'menu-open' : ''}`}>
      <Link to="/" className="wordmark" onClick={() => { setIsOpen(false); if (pathname === '/') window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label="Zimaad home">zimaad<span>.</span></Link>
      <nav className="desktop-nav" aria-label="Main navigation">
        {items.map(item => <a href={`/#${item.id}`} key={item.id}>{item.label}</a>)}
      </nav>
      <a className="nav-contact" href="/#contact">Let's talk <span aria-hidden="true">↗</span></a>
      <button ref={menuButton} className="menu-toggle" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} aria-controls="mobile-navigation" aria-label={isOpen ? 'Close menu' : 'Open menu'}><span /><span /></button>
      <nav id="mobile-navigation" className="mobile-nav" aria-label="Mobile navigation" inert={!isOpen}>
        {[...items, { label: 'FAQ', id: 'faq' }, { label: "Let's talk", id: 'contact' }].map((item, i) => (
          <a key={item.id} href={`/#${item.id}`} onClick={() => setIsOpen(false)}><span className="eyebrow">0{i + 1}</span>{item.label}<span aria-hidden="true">↗</span></a>
        ))}
        <p className="eyebrow">Good ideas start with a conversation.</p>
      </nav>
    </header>
  );
}
