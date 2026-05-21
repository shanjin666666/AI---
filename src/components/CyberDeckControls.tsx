import React, { useRef, useState } from 'react';
import { 
  Play, Pause, SkipForward, SkipBack, Volume2, 
  Upload, Sliders, Waves, Radio, Activity, Repeat, RefreshCw, FileText
} from 'lucide-react';
import { Song, SynthParams, OscillatorType } from '../types';

interface CyberDeckControlsProps {
  currentSong: Song;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  synthParams: SynthParams;
  volume: number;
  onPlayToggle: () => void;
  onPrevSong: () => void;
  onNextSong: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (vol: number) => void;
  onSynthParamChange: (param: keyof SynthParams, value: any) => void;
  onFileUpload: (file: File) => void;
  onLyricUpload?: (file: File) => void;
  hasCustomFile: boolean;
  onResetCustomFile: () => void;
  customLyricName?: string;
  onResetCustomLyrics?: () => void;
}

export function CyberDeckControls({
  currentSong,
  isPlaying,
  currentTime,
  duration,
  synthParams,
  volume,
  onPlayToggle,
  onPrevSong,
  onNextSong,
  onSeek,
  onVolumeChange,
  onSynthParamChange,
  onFileUpload,
  onLyricUpload,
  hasCustomFile,
  onResetCustomFile,
  customLyricName,
  onResetCustomLyrics
}: CyberDeckControlsProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lyricInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingSong, setIsDraggingSong] = useState(false);
  const [isDraggingLyrics, setIsDraggingLyrics] = useState(false);
  const [activeParamTab, setActiveParamTab] = useState<'synth' | 'equalizer'>('synth');

  const handleLyricFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      if (onLyricUpload) {
        onLyricUpload(e.target.files[0]);
      }
    }
  };

  // Format seconds to [MM:SS]
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleProgressBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = rect.width;
    const ratio = clickX / width;
    onSeek(ratio * duration);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingSong(true);
  };

  const handleDragLeave = () => {
    setIsDraggingSong(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingSong(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFileUpload(e.target.files[0]);
    }
  };

  // List of oscillators for synth parameters
  const oscillators: OscillatorType[] = ['sine', 'square', 'sawtooth', 'triangle'];

  return (
    <div id="deck-controller" className="w-full flex flex-col space-y-4">
      {/* 1. Track Timeline Scrubber Bar */}
      <div id="audio-scrubber-segment" className="flex flex-col space-y-1.5 glass-card p-4 rounded-xl">
        <div className="flex items-center justify-between text-[11px] font-mono text-cyan-500 select-none">
          <span className="flex items-center space-x-1">
            <span className={`w-1.5 h-1.5 rounded-full ${isPlaying ? 'bg-cyan-400 animate-ping' : 'bg-slate-600'}`} />
            <span>{currentSong.id === 'uploaded_file' ? 'LOCAL_DECK_BUSY' : 'CORE_STREAM'}</span>
          </span>
          <span className="text-slate-400">{currentSong.type === 'synth' ? 'SYNTH_PROMPT_EMULATOR' : 'MP3_SOURCE_LAYER'}</span>
        </div>

        {/* Outer track bar slider spacer */}
        <div 
          onClick={handleProgressBarClick}
          className="relative w-full h-3 bg-slate-950 rounded border border-cyan-900/30 cursor-pointer flex items-center group"
        >
          {/* Static design ticks on background */}
          <div className="absolute inset-x-0 h-full flex justify-between pointer-events-none opacity-20 px-1">
            {[...Array(12)].map((_, i) => (
              <div key={i} className="w-[1px] h-full bg-cyan-400" />
            ))}
          </div>

          {/* Progress bar fill */}
          <div 
            className="h-full bg-gradient-to-r from-indigo-500 via-cyan-500 to-cyan-400 opacity-85 transition-all shadow-[0_0_8px_rgba(34,211,238,0.6)]"
            style={{ width: `${(currentTime / duration) * 100}%` }}
          />

          {/* Draggable slider bead */}
          <div 
            className="absolute h-5 w-1.5 bg-cyan-300 border border-cyan-500 rounded-sm top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity"
            style={{ left: `calc(${(currentTime / duration) * 100}% - 3px)` }}
          />
        </div>

        {/* Timeline values */}
        <div className="flex items-center justify-between text-[10px] font-mono select-none">
          <span className="text-cyan-400">{formatTime(currentTime)}</span>
          <span className="text-slate-500">LEN: {formatTime(duration)}</span>
        </div>
      </div>

      {/* 2. Cyber Transport Dial Buttons & Volume Spacer */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Playback Buttons Unit */}
        <div className="flex items-center justify-center space-x-5 glass-card p-3 rounded-xl shadow-inner">
          <button 
            onClick={onPrevSong}
            className="p-2.5 rounded-full border border-slate-800 bg-slate-950/60 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/30 hover:shadow-[0_0_8px_rgba(6,182,212,0.2)] active:scale-95 transition-all"
            title="Previous Track"
          >
            <SkipBack className="w-5 h-5" />
          </button>

          {/* Glow Active Center Dial Play Button */}
          <button 
            onClick={onPlayToggle}
            className={`p-4 rounded-full border flex items-center justify-center transition-all active:scale-90 ${
              isPlaying 
                ? 'bg-cyan-500 text-[#070c14] border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.8)]' 
                : 'bg-slate-950 text-cyan-400 border-cyan-500/40 hover:shadow-[0_0_15px_rgba(6,182,212,0.4)]'
            }`}
            title={isPlaying ? "Pause" : "Play Theme"}
          >
            {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
          </button>

          <button 
            onClick={onNextSong}
            className="p-2.5 rounded-full border border-slate-800 bg-slate-950/60 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/30 hover:shadow-[0_0_8px_rgba(6,182,212,0.2)] active:scale-95 transition-all"
            title="Next Track"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>

        {/* Volume controls with high contrast cylinder slider */}
        <div className="flex items-center justify-between space-x-3 glass-card p-3 rounded-xl px-4 font-mono text-[11px]">
          <div className="flex items-center space-x-2 text-slate-400 select-none">
            <Volume2 className="w-4 h-4 text-cyan-500" />
            <span>VOL_GAIN:</span>
          </div>
          <div className="flex-1 flex items-center space-x-2">
            <input 
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              className="w-full accent-cyan-400 hover:accent-cyan-300 h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer border border-cyan-500/10"
            />
            <span className="text-cyan-400 w-8 text-right">{Math.round(volume * 100)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
