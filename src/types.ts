export interface LyricsLine {
  time: number; // Time in seconds when this line starts
  text: string;
}

export interface LyricsMetadata {
  ti?: string;  // title
  ar?: string;  // artist
  al?: string;  // album
  by?: string;  // lyricist / author
  offset?: string;
  [key: string]: string | undefined;
}

export type OscillatorType = 'sine' | 'square' | 'sawtooth' | 'triangle';

export interface SynthParams {
  reverb: number;      // 0 - 100
  tempo: number;       // 60 - 150 bpm
  oscillator: OscillatorType;
  resonance: number;   // 0 - 100 (filters Q)
  bassGlow: number;    // 0 - 100
  filterCutoff: number; // 200 - 2000 Hz
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  coverUrl: string;
  lyrics: LyricsLine[];
  type: 'synth' | 'audio';
  audioUrl?: string; // Optional URL for audio-based songs
  duration: number; // Approximate or actual duration in seconds
}
