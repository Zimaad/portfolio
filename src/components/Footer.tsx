export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="flex flex-col items-center md:items-start gap-4">
        <div className="text-lg font-bold cormorant text-neutral-50 uppercase tracking-widest">ZIMAAD</div>
        <p className="manrope text-[11px] text-neutral-300 geist text-center md:text-left">© 2026 ZIMAAD / BUILDING THE FUTURE, ONE PROJECT AT A TIME</p>
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3 md:gap-x-12 justify-center">
        <a className="geist text-[10px] tracking-[0.2em] text-neutral-300 hover:underline hover:decoration-4 transition-all duration-300" href="https://github.com/Zimaad" target="_blank" rel="noopener noreferrer">GITHUB</a>
        <a className="geist text-[10px] tracking-[0.2em] text-neutral-300 hover:underline hover:decoration-4 transition-all duration-300" href="https://linkedin.com/in/zimaad" target="_blank" rel="noopener noreferrer">LINKEDIN</a>
        <a className="geist text-[10px] tracking-[0.2em] text-neutral-300 hover:underline hover:decoration-4 transition-all duration-300" href="/resume.pdf" target="_blank" rel="noopener noreferrer">RESUME</a>
        <a className="geist text-[10px] tracking-[0.2em] text-neutral-300 hover:underline hover:decoration-4 transition-all duration-300" href="mailto:zimaadazhari@gmail.com">EMAIL</a>
      </div>
    </footer>
  );
}
