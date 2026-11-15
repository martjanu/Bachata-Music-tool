// Mirrors server/src/bachata/models.py — keep in sync by hand.

export type Status = 'queued' | 'ingesting' | 'separating' | 'analyzing' | 'encoding' | 'ready' | 'failed'
export type SectionType = 'intro' | 'derecho' | 'majao' | 'mambo' | 'break' | 'outro'

export interface Stem {
  lane: string
  file: string
  approximate: boolean
}

export interface Track {
  id: string
  title: string
  artist: string | null
  source: { kind: 'file' | 'youtube'; url: string | null; filename: string | null }
  duration: number | null
  status: Status
  progress: number
  error: string | null
  stems: Stem[]
  created_at: string
  revision: number
}

export interface Section {
  type: SectionType
  start: number
  end: number
}

export interface Analysis {
  bpm: number
  beats: number[]
  downbeats: number[]
  one_index: number
  sections: Section[]
}

export interface Edits {
  one_shift: number
  sections: Section[] | null
}

export type Peaks = Record<string, number[]>
