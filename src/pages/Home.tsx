import World from '../components/World'
import Hero from '../components/Hero'
import About from '../components/About'
import Skills from '../components/Skills'
import Projects from '../components/Projects'
import Experience from '../components/Experience'
import FAQ from '../components/FAQ'
import Contact from '../components/Contact'
import Footer from '../components/Footer'

export default function Home() {
  return (
    <>
    <World />
    <main id="main-content" className="home-page relative z-10 w-full">
      <Hero />
      <About />
      {/* Open stretches with nothing to read: the dive to the city, then the way into the penthouse */}
      <div className="flight flight-plunge" data-stage="2" aria-hidden="true" />
      <Experience />
      <div className="flight flight-arrival" data-stage="4" aria-hidden="true" />
      <Projects />
      <Skills />
      <FAQ />
      {/* One screen tall, so the page ends on a complete picture */}
      <div className="last-frame" data-stage="8">
        <Contact />
        <Footer />
      </div>
    </main>
    </>
  )
}

