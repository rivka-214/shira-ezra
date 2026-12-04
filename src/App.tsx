import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

/** Opened as a saved .html file (file://) there is no server path, so keep routes in memory. */
const Router = typeof window !== 'undefined' && window.location.protocol === 'file:' ? MemoryRouter : BrowserRouter
import { AccessibilityWidget } from './components/layout/AccessibilityWidget'
import { CookieBanner } from './components/layout/CookieBanner'
import { PageTransition } from './components/motion/PageTransition'
import { ChumashPage } from './pages/ChumashPage'
import { BusinessPage } from './pages/BusinessPage'
import { EventsPage } from './pages/EventsPage'
import { HomePage } from './pages/HomePage'
import { MarathonPage } from './pages/MarathonPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { VideoPage } from './pages/VideoPage'

function RouteWipe() {
  const { pathname } = useLocation()
  const prev = useRef(pathname)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (prev.current === pathname) return
    prev.current = pathname
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setTick((n) => n + 1)
  }, [pathname])

  if (tick === 0) return null
  return <div key={tick} className="route-wipe" aria-hidden="true" />
}

/** Set when building the chumash page as its own site (its own link, not under the main site). */
const STANDALONE_CHUMASH = import.meta.env.VITE_STANDALONE_CHUMASH === '1'

export default function App() {
  if (STANDALONE_CHUMASH) {
    return (
      <Router>
        <AccessibilityWidget />
        <Routes>
          <Route path="*" element={<ChumashPage />} />
        </Routes>
      </Router>
    )
  }
  return (
    <Router>
      <RouteWipe />
      <CookieBanner />
      <AccessibilityWidget />
      <PageTransition>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/video" element={<VideoPage />} />
          <Route path="/business" element={<BusinessPage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/marathon" element={<MarathonPage />} />
          <Route path="/chumash" element={<ChumashPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
        </Routes>
      </PageTransition>
    </Router>
  )
}
