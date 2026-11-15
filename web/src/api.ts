import type { Analysis, Edits, Peaks, Track } from './types'

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()) || res.statusText}`)
  return res.json() as Promise<T>
}

export const api = {
  tracks: () => fetch('/api/tracks').then(json<Track[]>),
  track: (id: string) => fetch(`/api/tracks/${id}`).then(json<Track>),

  upload: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return fetch('/api/tracks', { method: 'POST', body }).then(json<Track>)
  },

  fromUrl: (url: string) =>
    fetch('/api/tracks/from-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    }).then(json<Track>),

  retry: (id: string) => fetch(`/api/tracks/${id}/retry`, { method: 'POST' }).then(json<Track>),
  remove: (id: string) => fetch(`/api/tracks/${id}`, { method: 'DELETE' }),

  analysis: (id: string) => fetch(`/api/tracks/${id}/analysis`).then(json<{ analysis: Analysis | null; edits: Edits }>),

  saveEdits: (id: string, edits: Edits) =>
    fetch(`/api/tracks/${id}/edits`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(edits),
    }).then(json<Edits>),

  // These files are cached as immutable; the revision changes when a track is redone.
  peaks: (t: Track) => fetch(`/api/tracks/${t.id}/files/peaks.json?v=${t.revision}`).then(json<Peaks>),
  stemUrl: (t: Track, file: string) => `/api/tracks/${t.id}/files/stems/${file}?v=${t.revision}`,

  /** Follow a track's processing until it is ready or failed. Returns an unsubscribe function. */
  follow: (id: string, onUpdate: (t: Track) => void) => {
    const es = new EventSource(`/api/tracks/${id}/events`)
    es.onmessage = (e) => {
      const track = JSON.parse(e.data) as Track
      onUpdate(track)
      if (track.status === 'ready' || track.status === 'failed') es.close()
    }
    return () => es.close()
  },
}
