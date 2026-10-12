import { useEffect, useState } from 'react'
import { LibraryView } from './components/LibraryView'
import { PracticeView } from './components/PracticeView'

// Two screens, routed by hash so a reload keeps you on the same song: #/track/<id>
function useHashRoute(): string | null {
  const read = () => location.hash.match(/^#\/track\/([0-9a-f]{12})$/)?.[1] ?? null
  const [trackId, setTrackId] = useState(read)
  useEffect(() => {
    const onChange = () => setTrackId(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return trackId
}

export function App() {
  const trackId = useHashRoute()
  return trackId ? <PracticeView key={trackId} trackId={trackId} /> : <LibraryView />
}

export const Logo = () => (
  <a href="#/" className="logo">
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="#F2A541" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 18v-6M9 22V6M14 17v-6M19 21V7M24 16v-4" />
    </svg>
    Musicality
  </a>
)
