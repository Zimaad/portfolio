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
    <main id="main-content" className="home-page relative z-10 w-full">
      <Hero />
      <About />
      <Experience />
      <Projects />
      <Skills />
      <FAQ />
      <Contact />
      <Footer />
    </main>
  )
}

