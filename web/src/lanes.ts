// Display info for each lane the server can produce (see LANE_ORDER in separate.py).
export interface LaneInfo {
  name: string
  role: string
  color: string
  /** Played as one channel to save memory; only for lanes that sit in the centre anyway. */
  mono?: boolean
}

export const LANES: Record<string, LaneInfo> = {
  vocals: { name: 'Vocals', role: 'Lyrics and phrasing', color: '#E8D5A8' },
  guitars: { name: 'Guitars', role: 'Requinto and segunda', color: '#F2A541' },
  bass: { name: 'Bass', role: 'Marks the 1 and 5', color: '#6E9BF2', mono: true },
  percussion: { name: 'Percussion', role: 'Bongó, güira, cencerro', color: '#E0635A' },
  other: { name: 'Other', role: 'Everything else', color: '#9A8FC8' },
}

export const laneInfo = (lane: string): LaneInfo => LANES[lane] ?? { name: lane, role: '', color: '#A3A4AC' }

export interface FocusPreset {
  title: string
  description: string
  solo: string[] // empty = full mix
}

export const PRESETS: FocusPreset[] = [
  { title: 'Find the 1', description: 'Bass alone. The low note that starts each phrase is your 1.', solo: ['bass'] },
  { title: 'Feel the 4 and 8', description: 'Percussion alone. Hear the accent where the tap lands.', solo: ['percussion'] },
  { title: 'Guitar conversation', description: 'Requinto and segunda. Shape body movement and styling.', solo: ['guitars'] },
  { title: 'Ride the vocals', description: 'Vocals only. Practise pauses and breaks on phrase endings.', solo: ['vocals'] },
  { title: 'Full mix', description: 'Everything back in. Check you still hear what you trained.', solo: [] },
]
