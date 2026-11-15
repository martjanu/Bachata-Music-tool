import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { Logo } from '../App'
import type { Track } from '../types'

const STATUS_TEXT: Record<Track['status'], string> = {
  queued: 'Waiting',
  ingesting: 'Reading audio',
  separating: 'Splitting instruments',
  analyzing: 'Finding beats and sections',
  encoding: 'Finishing up',
  ready: 'Ready',
  failed: 'Failed',
}

export function LibraryView() {
  const [tracks, setTracks] = useState<Track[]>([])
  const [tab, setTab] = useState<'file' | 'link'>('file')
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api.tracks().then(setTracks, (e) => setError(String(e)))
  }, [])

  // Follow every unfinished track over SSE.
  const pendingIds = tracks.filter((t) => t.status !== 'ready' && t.status !== 'failed').map((t) => t.id).join()
  useEffect(() => {
    const unsubs = pendingIds
      .split(',')
      .filter(Boolean)
      .map((id) => api.follow(id, (t) => setTracks((ts) => ts.map((x) => (x.id === t.id ? t : x)))))
    return () => unsubs.forEach((u) => u())
  }, [pendingIds])

  const added = (t: Track) => {
    setTracks((ts) => [t, ...ts])
    setError(null)
  }
  const reprocess = (t: Track) =>
    api.retry(t.id).then((n) => setTracks((ts) => ts.map((x) => (x.id === n.id ? n : x))), (e) => setError(String(e)))
  const uploadFiles =(files: FileList | null) => {
    for (const f of Array.from(files ?? [])) api.upload(f).then(added, (e) => setError(String(e)))
  }
  const submitUrl = (e: React.FormEvent) => {
    e.preventDefault()
    if (!url.trim()) return
    api.fromUrl(url.trim()).then((t) => (added(t), setUrl('')), (e) => setError(String(e)))
  }

  return (
    <div className="app">
      <header className="topbar">
        <Logo />
      </header>
      <main className="library">
        <section className="import" aria-label="Import">
          <h1>Bring in a song</h1>
          <p className="muted">
            It gets split into instruments, and the tempo, the 1 and the sections are found so you can loop them.
          </p>

          <div className="tabs" role="tablist" aria-label="Source">
            <button role="tab" aria-selected={tab === 'file'} onClick={() => setTab('file')}>Audio file</button>
            <button role="tab" aria-selected={tab === 'link'} onClick={() => setTab('link')}>YouTube link</button>
          </div>

          {tab === 'file' ? (
            <label
              className={`dropzone${dragging ? ' dragging' : ''}`}
              onDragOver={(e) => (e.preventDefault(), setDragging(true))}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => (e.preventDefault(), setDragging(false), uploadFiles(e.dataTransfer.files))}
            >
              <span className="dropzone-title">Drop audio files here</span>
              <span className="muted">MP3, WAV, FLAC, M4A, OGG — anything ffmpeg reads</span>
              <span className="button secondary">Browse files</span>
              <input ref={fileInput} type="file" accept="audio/*,video/*" multiple hidden onChange={(e) => uploadFiles(e.target.files)} />
            </label>
          ) : (
            <form className="url-form" onSubmit={submitUrl}>
              <label htmlFor="yt">YouTube link</label>
              <div className="row">
                <input id="yt" type="url" placeholder="https://www.youtube.com/watch?v=…" value={url} onChange={(e) => setUrl(e.target.value)} />
                <button className="button primary" type="submit">Import</button>
              </div>
            </form>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </section>

        <section className="tracks" aria-label="Your songs">
          <h2>Your songs</h2>
          {tracks.length === 0 && <p className="muted">Nothing imported yet.</p>}
          <ul>
            {tracks.map((t) => (
              <li key={t.id} className="track-row">
                <div className="track-info">
                  {t.status === 'ready' ? (
                    <a href={`#/track/${t.id}`} className="track-title">{t.title}</a>
                  ) : (
                    <span className="track-title">{t.title}</span>
                  )}
                  <span className="muted small">
                    {t.artist ?? (t.source.kind === 'youtube' ? 'YouTube' : t.source.filename)}
                    {t.status !== 'ready' && ` · ${STATUS_TEXT[t.status]}`}
                  </span>
                  {t.status === 'failed' && <span className="error small">{t.error}</span>}
                  {t.status !== 'ready' && t.status !== 'failed' && (
                    <progress max={1} value={t.progress} aria-label={`${t.title} progress`} />
                  )}
                </div>
                <div className="row">
                  {t.status === 'failed' && (
                    <button className="button secondary" onClick={() => reprocess(t)}>Retry</button>
                  )}
                  {t.status === 'ready' && (
                    <button
                      className="button ghost"
                      title="Split and analyse this song again. Your section edits are kept."
                      onClick={() => confirm(`Process “${t.title}” again? It will be unavailable until it finishes.`) && reprocess(t)}
                    >
                      Redo
                    </button>
                  )}
                  <button
                    className="button ghost"
                    aria-label={`Delete ${t.title}`}
                    onClick={() => confirm(`Delete “${t.title}”?`) && api.remove(t.id).then(() => setTracks((ts) => ts.filter((x) => x.id !== t.id)))}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  )
}
