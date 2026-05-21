import { useMemo } from 'react';
import { LyricsLine, LyricsMetadata } from '../types';

interface LyricsDisplayProps {
  lyrics: LyricsLine[];
  currentTime: number;
  onSeekToLyric: (seconds: number) => void;
  isPlaying: boolean;
  meta?: LyricsMetadata;
}

// Each lyric line occupies this many px of vertical space
const LINE_HEIGHT = 52;
// Active line anchor: 2nd line from top (2 * LINE_HEIGHT)
const ANCHOR_Y = 104;

export function LyricsDisplay({ lyrics, currentTime, onSeekToLyric, isPlaying, meta }: LyricsDisplayProps) {
  // Find the currently active lyric index
  const activeIndex = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < lyrics.length; i++) {
      if (currentTime >= lyrics[i].time) {
        idx = i;
      } else {
        break;
      }
    }
    return idx === -1 && lyrics.length > 0 ? 0 : idx;
  }, [lyrics, currentTime]);

  // Sub-progress for active line
  const progressPercent = (id: number) => {
    if (id < activeIndex) return 100;
    if (id > activeIndex) return 0;
    const currentLineTime = lyrics[id].time;
    const nextLineTime = lyrics[id + 1] ? lyrics[id + 1].time : currentLineTime + 8;
    const duration = nextLineTime - currentLineTime;
    const elapsed = currentTime - currentLineTime;
    return Math.min(100, Math.max(0, (elapsed / duration) * 100));
  };

  // Metadata labels
  const metaEntries: { label: string; value: string }[] = [];
  if (meta?.ti) metaEntries.push({ label: 'TITLE', value: meta.ti });
  if (meta?.ar) metaEntries.push({ label: 'ARTIST', value: meta.ar });
  if (meta?.by) metaEntries.push({ label: 'LYRICIST', value: meta.by });
  if (meta?.al) metaEntries.push({ label: 'URL', value: meta.al });

  return (
    <div id="lyrics-subsystem" className="relative w-full h-full rounded-2xl glass-card overflow-hidden flex flex-col">
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between border-b border-white/10 px-4 py-2 text-[10px] uppercase font-mono text-cyan-400">
        <div className="flex items-center space-x-1.5">
          <span className="w-1.5 h-1.5 bg-cyan-400 animate-ping rounded-full" />
          <span>Vocal_Holo_Lyrics</span>
        </div>
        <span>Flow: On</span>
      </div>

      {/* Metadata info block */}
      {metaEntries.length > 0 && (
        <div className="shrink-0 mx-4 mt-3 px-3 py-2 border border-cyan-500/15 rounded-lg bg-cyan-950/20 space-y-1">
          {metaEntries.map(({ label, value }) => (
            <div key={label} className="text-[10px] font-mono flex items-center space-x-2">
              <span className="text-cyan-500/70 uppercase tracking-wider shrink-0">{label}:</span>
              <span className="text-slate-300">{value}</span>
            </div>
          ))}
        </div>
      )}

      {/* Flowing lyrics viewport */}
      <div
        className="relative flex-1 min-h-0 overflow-hidden"
        style={{ transition: 'none' }}
      >
        {/* Top fade mask */}
        <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#0a0f1a] via-[#0a0f1a]/60 to-transparent pointer-events-none z-10" />
        {/* Bottom fade mask */}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0a0f1a] via-[#0a0f1a]/60 to-transparent pointer-events-none z-10" />

        {/* Lines container — NO transition, position snaps instantly */}
        <div className="w-full h-full relative" style={{ transition: 'none' }}>
          {lyrics.map((line, idx) => {
            const isActive = idx === activeIndex;
            const dist = idx - activeIndex;

            // Absolute pixel position: active line at ANCHOR_Y, others offset by distance
            const topPx = ANCHOR_Y + dist * LINE_HEIGHT;

            // Opacity fade based on distance from active
            let opacity: number;
            if (dist === 0) opacity = 1;
            else if (dist === -1) opacity = 0.55;
            else if (dist === 1) opacity = 0.6;
            else if (dist === -2) opacity = 0.25;
            else if (dist === 2) opacity = 0.3;
            else if (Math.abs(dist) === 3) opacity = 0.12;
            else if (Math.abs(dist) === 4) opacity = 0.05;
            else opacity = 0;

            return (
              <button
                key={idx}
                onClick={() => onSeekToLyric(line.time)}
                className="absolute left-0 right-0 text-left py-1.5 px-5 focus:outline-none rounded-lg group border flex flex-col items-start"
                style={{
                  top: `${topPx}px`,
                  opacity,
                  // Active line: position snaps instantly, only opacity fades
                  // Other lines: position + opacity both slide smoothly upward
                  transition: isActive
                    ? 'opacity 0.4s ease-out'
                    : 'top 0.6s ease-out, opacity 0.5s ease-out',
                  pointerEvents: opacity < 0.05 ? 'none' : 'auto',
                  borderColor: 'transparent',
                }}
              >
                {/* Active scanner line */}
                {isActive && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.8)]" />
                )}

                {/* Timestamp tag */}
                <div className={`text-[9px] font-mono mb-0.5 flex items-center space-x-1 transition-colors duration-300 ${
                  isActive ? 'text-cyan-400' : 'text-slate-600 group-hover:text-cyan-500/50'
                }`}>
                  <span>{`[T+${String(Math.floor(line.time / 60)).padStart(2, '0')}:${String(Math.floor(line.time % 60)).padStart(2, '0')}]`}</span>
                  {isActive && isPlaying && (
                    <span className="flex items-center space-x-0.5 ml-1.5 animate-pulse">
                      <span className="w-1 h-2 bg-cyan-400 rounded-sm animate-[bounce_0.8s_infinite]" />
                      <span className="w-1 h-3 bg-cyan-400 rounded-sm animate-[bounce_0.8s_infinite_0.2s]" />
                      <span className="w-1 h-1.5 bg-cyan-400 rounded-sm animate-[bounce_0.8s_infinite_0.4s]" />
                    </span>
                  )}
                </div>

                {/* Lyric text */}
                <div className={`text-sm sm:text-base font-sans tracking-wide leading-relaxed truncate w-full ${
                  isActive
                    ? 'text-cyan-300 font-medium shadow-glow translate-x-1'
                    : 'text-slate-400 hover:text-slate-200'
                }`}>
                  {line.text}
                </div>

                {/* Sub progress bar for active line */}
                {isActive && (
                  <div className="w-full h-[2px] bg-slate-900 rounded-full mt-1.5 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.8)]"
                      style={{ width: `${progressPercent(idx)}%`, transition: 'width 0.3s linear' }}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="shrink-0 border-t border-cyan-500/10 px-4 py-1.5 text-[8px] font-mono text-slate-500 flex items-center justify-between">
        <span>* CLICK ANY LYRIC ROW TO SEEK</span>
        <span>FLOW_MODE: ACTIVE</span>
      </div>
    </div>
  );
}
