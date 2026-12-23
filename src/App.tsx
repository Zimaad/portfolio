import { Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import ScrollManager from './components/ScrollManager'
import PageHead from './components/PageHead'
import Home from './pages/Home'
import ServicePage from './pages/ServicePage'
import NotFound from './pages/NotFound'
import ProjectDetail from './components/ProjectDetail'
import CustomCursor from './components/CustomCursor'

/** Rendered inside a router: BrowserRouter in the browser, StaticRouter at build time. */
export default function App() {
  return (
    <>
      <PageHead />
      <ScrollManager />
      <a className="skip-link" href="#main-content">Skip to content</a>
      <CustomCursor />

      {/* Subtle film-grain noise overlay */}
      <div className="noise-overlay" aria-hidden="true" />

      <Navbar />

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/services/:slug" element={<ServicePage />} />
        <Route path="/project/:slug" element={<ProjectDetail />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  )
}
