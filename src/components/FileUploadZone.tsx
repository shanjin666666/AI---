import React, { useRef, useState } from 'react';
import { Upload, FileText } from 'lucide-react';

interface FileUploadZoneProps {
  onFileUpload: (file: File) => void;
  onLyricUpload: (file: File) => void;
  hasCustomFile: boolean;
  currentSongTitle: string;
  onResetCustomFile: () => void;
  customLyricName?: string;
  onResetCustomLyrics?: () => void;
}

export function FileUploadZone({
  onFileUpload,
  onLyricUpload,
  hasCustomFile,
  currentSongTitle,
  onResetCustomFile,
  customLyricName,
  onResetCustomLyrics
}: FileUploadZoneProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lyricInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingSong, setIsDraggingSong] = useState(false);
  const [isDraggingLyrics, setIsDraggingLyrics] = useState(false);

  const handleLyricFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onLyricUpload(e.target.files[0]);
    }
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

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {/* Dropzone A: Song Upload */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`p-3.5 rounded-xl border border-dashed transition-all cursor-pointer flex flex-col items-center justify-center text-center min-h-[115px] ${
          isDraggingSong
            ? 'cyan-pulse border-cyan-400 bg-cyan-950/25 text-cyan-300'
            : hasCustomFile
              ? 'border-indigo-500/30 bg-indigo-950/10 text-indigo-400 hover:bg-slate-900/60 hover:border-cyan-500/30'
              : 'border-cyan-500/15 hover:border-cyan-500/40 hover:bg-slate-900/45 text-slate-400'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleFileChange}
        />
        {hasCustomFile ? (
          <div className="flex flex-col items-center space-y-1 w-full">
            <span className="text-[10px] font-mono text-indigo-400 font-bold uppercase tracking-wider select-none">✓ ACTIVE AUDIO</span>
            <div className="text-[11px] font-mono truncate max-w-full px-1 text-indigo-300" title={currentSongTitle}>
              {currentSongTitle}
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onResetCustomFile();
              }}
              className="text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 mt-1 rounded bg-red-950/50 hover:bg-red-900/60 text-red-500 border border-red-500/20 active:scale-95 transition-all cursor-pointer"
            >
              REMOVE_AUDIO
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-0.5 select-none font-mono">
            <Upload className="w-5 h-5 text-cyan-500 mb-1" />
            <span className="text-[11px] font-medium text-slate-305 uppercase">LOAD_AUDIO_SONG</span>
            <span className="text-[8px] text-slate-500 tracking-wide uppercase">DRAG & DROP OR EXPLORE (MP3/WAV)</span>
          </div>
        )}
      </div>

      {/* Dropzone B: Lyric Upload */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingLyrics(true);
        }}
        onDragLeave={() => setIsDraggingLyrics(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingLyrics(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onLyricUpload(e.dataTransfer.files[0]);
          }
        }}
        onClick={() => lyricInputRef.current?.click()}
        className={`p-3.5 rounded-xl border border-dashed transition-all cursor-pointer flex flex-col items-center justify-center text-center min-h-[115px] ${
          isDraggingLyrics
            ? 'cyan-pulse border-cyan-400 bg-cyan-950/25 text-cyan-300'
            : customLyricName
              ? 'border-cyan-500/30 bg-cyan-950/10 text-cyan-400 hover:bg-slate-900/60 hover:border-cyan-500/30'
              : 'border-cyan-500/15 hover:border-cyan-500/40 hover:bg-slate-900/45 text-slate-400'
        }`}
      >
        <input
          ref={lyricInputRef}
          type="file"
          accept=".lrc,.krc,.txt"
          className="hidden"
          onChange={handleLyricFileChange}
        />
        {customLyricName ? (
          <div className="flex flex-col items-center space-y-1 w-full">
            <span className="text-[10px] font-mono text-cyan-400 font-bold uppercase tracking-wider select-none">✓ ACTIVE LYRIC</span>
            <div className="text-[11px] font-mono truncate max-w-full px-1 text-cyan-300" title={customLyricName}>
              {customLyricName}
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onResetCustomLyrics?.();
              }}
              className="text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 mt-1 rounded bg-red-950/50 hover:bg-red-900/60 text-red-500 border border-red-500/20 active:scale-95 transition-all cursor-pointer"
            >
              REMOVE_LYRICS
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-0.5 select-none font-mono">
            <FileText className="w-5 h-5 text-cyan-500 mb-1" />
            <span className="text-[11px] font-medium text-slate-305 uppercase">LOAD_LYRIC_LRC</span>
            <span className="text-[8px] text-slate-500 tracking-wide uppercase">DRAG & DROP OR EXPLORE (LRC/KRC)</span>
          </div>
        )}
      </div>
    </div>
  );
}
