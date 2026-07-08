import React, { useEffect, useRef, useState } from 'react';
import { 
  Music, Volume2, Cpu, Disc, Activity, Compass, Info, LogOut, Radio
} from 'lucide-react';
import { Song, SynthParams, LyricsLine, LyricsMetadata } from './types';
import { songsData } from './data/songs';
import { SynthEngine } from './components/SynthEngine';
import { AudioVisualizer } from './components/AudioVisualizer';
import { AlbumCover } from './components/AlbumCover';
import { LyricsDisplay } from './components/LyricsDisplay';
import { CyberDeckControls } from './components/CyberDeckControls';
import { FileUploadZone } from './components/FileUploadZone';
import { parseLyrics, parseLyricsFromFile } from './utils/lyricParser';

const idleSong: Song = {
  id: 'idle',
  title: 'NO SIGNAL',
  artist: 'SYSTEM',
  coverUrl: '',
  lyrics: [],
  type: 'audio',
  duration: 0
};

export default function App() {
  const [songs, setSongs] = useState<Song[]>(songsData);
  const [currentSongIndex, setCurrentSongIndex] = useState(0);
  const [currentSong, setCurrentSong] = useState<Song>(idleSong);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [hasCustomFile, setHasCustomFile] = useState(false);
  const [customSong, setCustomSong] = useState<Song | null>(null);
  const [customLyricName, setCustomLyricName] = useState<string>('');
  const [bufferedLyrics, setBufferedLyrics] = useState<LyricsLine[] | null>(null);
  const [bufferedLyricName, setBufferedLyricName] = useState<string>('');
  const [lyricsMeta, setLyricsMeta] = useState<LyricsMetadata>({});

  // Local clock state (reserved for future use)
  const [_utcTime, setUtcTime] = useState('');

  // Synth Parameters
  const [synthParams, setSynthParams] = useState<SynthParams>({
    reverb: 40,
    tempo: 100,
    oscillator: 'triangle',
    resonance: 30,
    bassGlow: 50,
    filterCutoff: 1000
  });

  // Reference hooks
  const synthEngineRef = useRef<SynthEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  // Cover Art generated path
  const assetCoverPath = "/src/assets/images/liberty_island_cover_1779284663995.png";

  // Resume AudioContext — must be called inside user gesture handlers
  const resumeAudioContext = async () => {
    if (!synthEngineRef.current) return;
    const ctx = synthEngineRef.current.getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      await ctx.resume();
    }
  };

  // Safely call audio.play() — resumes AudioContext first, then plays
  const safeAudioPlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    await resumeAudioContext();

    // Re-connect the audio element through the synth engine analyser
    if (synthEngineRef.current) {
      synthEngineRef.current.connectAudioElement(audio);
      setAnalyser(synthEngineRef.current.getAnalyser());
    }

    try {
      await audio.play();
    } catch (err) {
      console.warn("Audio play failed:", err);
      setIsPlaying(false);
    }
  };

  // 1. Initialise Synthesizer Class and UTC Clock on Mount
  useEffect(() => {
    // Clock loop
    const updateTime = () => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      setUtcTime(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} LOCAL`);
    };
    updateTime();
    const clockTimer = setInterval(updateTime, 1000);

    // Synth Engine Init — guard against StrictMode double-mount:
    // MediaElementAudioSourceNode is permanently bound to the <audio> element
    // at the browser level. A second engine would fail to create it.
    if (!synthEngineRef.current) {
      const engine = new SynthEngine();
      engine.init();
      synthEngineRef.current = engine;
      setAnalyser(engine.getAnalyser());

      // Connect the audio element if it already mounted
      if (audioRef.current) {
        engine.connectAudioElement(audioRef.current);
      }
    }

    // Fill coverUrls inside songs array
    const hydratedSongs = songsData.map(song => ({
      ...song,
      coverUrl: assetCoverPath
    }));
    setSongs(hydratedSongs);
    setCurrentSong(hydratedSongs.length > 0 ? hydratedSongs[0] : idleSong);

    return () => {
      clearInterval(clockTimer);
      // Do NOT destroy the engine on cleanup — keep it alive across StrictMode remounts.
      // The engine's AudioContext and MediaElementSource are persistent.
    };
  }, []);

  // Sync volume adjustment to audio mechanisms
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
    if (synthEngineRef.current) {
      synthEngineRef.current.setVolume(volume);
    }
  }, [volume]);

  // Sync synth parameters triggers
  useEffect(() => {
    if (synthEngineRef.current) {
      synthEngineRef.current.updateParams(synthParams);
    }
  }, [synthParams]);

  // 2. Ticking Mechanism for Procedural Synthesizer Song (accurate delta step tracking)
  useEffect(() => {
    if (!isPlaying || currentSong.type !== 'synth' || duration <= 0) return;

    let lastFrameTime = performance.now();
    let animationId: number;

    const tick = () => {
      const now = performance.now();
      const delta = (now - lastFrameTime) / 1000; // time elapsed in seconds
      lastFrameTime = now;

      setCurrentTime(prev => {
        const nextTime = prev + delta;
        if (nextTime >= duration) {
          // Song ended — fully stop synth engine and reset state
          if (synthEngineRef.current) {
            synthEngineRef.current.stop();
          }
          setIsPlaying(false);
          return duration; // Stay at end, don't reset to 0
        }
        return nextTime;
      });

      animationId = requestAnimationFrame(tick);
    };

    animationId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationId);
  }, [isPlaying, currentSong, duration]);

  // Route any dynamically added HTML5 audio tag straight through our filter stack
  const handleAudioMount = (el: HTMLAudioElement) => {
    if (el) {
      audioRef.current = el;
      if (synthEngineRef.current) {
        synthEngineRef.current.connectAudioElement(el);
        el.volume = volume;
        setAnalyser(synthEngineRef.current.getAnalyser());
      }
    } else {
      audioRef.current = null;
    }
  };

  // 5. Playback Navigation Handlers
  const handlePlayToggle = () => {
    if (currentSong.id === 'idle') return;

    // Init synth engine on first user gesture
    if (synthEngineRef.current) {
      synthEngineRef.current.init();
      synthEngineRef.current.setVolume(volume);
      synthEngineRef.current.updateParams(synthParams);
      setAnalyser(synthEngineRef.current.getAnalyser());
    }

    if (isPlaying) {
      setIsPlaying(false);
      if (currentSong.type === 'synth' && synthEngineRef.current) {
        synthEngineRef.current.stop();
      } else if (audioRef.current) {
        audioRef.current.pause();
      }
    } else {
      // If song has ended, restart from beginning
      const hasEnded = duration > 0 && currentTime >= duration - 0.5;
      const startTime = hasEnded ? 0 : currentTime;

      if (hasEnded) {
        setCurrentTime(0);
        if (currentSong.type === 'audio' && audioRef.current) {
          audioRef.current.currentTime = 0;
        }
      }

      setIsPlaying(true);
      if (currentSong.type === 'synth' && synthEngineRef.current) {
        synthEngineRef.current.start(startTime);
      } else if (currentSong.type === 'audio') {
        safeAudioPlay();
      }
    }
  };

  const changeTrack = (targetSong: Song, autoPlayOverride?: boolean) => {
    // Clear out old song channels
    if (synthEngineRef.current) {
      synthEngineRef.current.stop();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    setCurrentSong(targetSong);
    setCurrentTime(0);
    setDuration(targetSong.duration);

    const shouldPlay = autoPlayOverride !== undefined ? autoPlayOverride : isPlaying;

    if (synthEngineRef.current) {
      setAnalyser(synthEngineRef.current.getAnalyser());
    }

    if (shouldPlay) {
      setIsPlaying(true);
      if (targetSong.type === 'synth' && synthEngineRef.current) {
        setTimeout(() => {
          if (synthEngineRef.current) {
            synthEngineRef.current.start(0);
          }
        }, 50);
      } else if (targetSong.type === 'audio') {
        // Wait for React to update the <audio src=...>, then play
        setTimeout(() => {
          safeAudioPlay();
        }, 100);
      }
    } else {
      setIsPlaying(false);
    }
  };

  const handleNextSong = () => {
    if (songs.length === 0) {
      changeTrack(idleSong);
      return;
    }
    if (hasCustomFile && currentSong.id === 'uploaded_file') {
      changeTrack(songs[0]);
    } else {
      const nextIndex = (currentSongIndex + 1) % songs.length;
      setCurrentSongIndex(nextIndex);
      changeTrack(songs[nextIndex]);
    }
  };

  const handlePrevSong = () => {
    if (songs.length === 0) {
      changeTrack(idleSong);
      return;
    }
    if (hasCustomFile && currentSong.id === 'uploaded_file') {
      changeTrack(songs[songs.length - 1]);
    } else {
      const prevIndex = currentSongIndex === 0 ? songs.length - 1 : currentSongIndex - 1;
      setCurrentSongIndex(prevIndex);
      changeTrack(songs[prevIndex]);
    }
  };

  const handleSeek = (seconds: number) => {
    const boundSec = Math.max(0, Math.min(duration, seconds));
    setCurrentTime(boundSec);

    if (currentSong.type === 'synth') {
      if (synthEngineRef.current) {
        synthEngineRef.current.stop();
        if (isPlaying) {
          synthEngineRef.current.start(boundSec);
        }
      }
    } else if (audioRef.current) {
      audioRef.current.currentTime = boundSec;
    }
  };

  const handleSeekToLyric = (seconds: number) => {
    handleSeek(seconds);
    // Auto-resume on seek to lyrics if user clicked when paused!
    if (!isPlaying) {
      handlePlayToggle();
    }
  };

  // 5. File upload integration
  const handleLyricUpload = async (file: File) => {
    const { lines: parsedLines, meta } = await parseLyricsFromFile(file);
    if (parsedLines.length > 0) {
      setCustomLyricName(file.name);
      setBufferedLyrics(parsedLines);
      setBufferedLyricName(file.name);
      setLyricsMeta(meta);

      if (customSong) {
        const updatedSong: Song = {
          ...customSong,
          lyrics: parsedLines
        };
        setCustomSong(updatedSong);
        if (currentSong.id === 'uploaded_file') {
          setCurrentSong(updatedSong);
        }
      }
    }
  };

  const handleResetCustomLyrics = () => {
    setCustomLyricName('');
    setBufferedLyrics(null);
    setBufferedLyricName('');
    setLyricsMeta({});
    if (customSong) {
      const updatedSong: Song = {
        ...customSong,
        lyrics: []
      };
      setCustomSong(updatedSong);
      if (currentSong.id === 'uploaded_file') {
        setCurrentSong(updatedSong);
      }
    }
  };

  const handleFileUpload = (file: File) => {
    const isLyric = file.name.endsWith('.lrc') || file.name.endsWith('.krc') || file.name.endsWith('.txt');
    if (isLyric) {
      handleLyricUpload(file);
      return;
    }

    // Explicitly wake up AudioContext on user drop/unload gesture
    if (synthEngineRef.current) {
      synthEngineRef.current.init();
      const ctx = synthEngineRef.current.getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume();
      }
    }

    const audioUrl = URL.createObjectURL(file);
    const finalLyrics = bufferedLyrics && bufferedLyrics.length > 0
      ? bufferedLyrics
      : [];

    const mockFileSong: Song = {
      id: 'uploaded_file',
      title: file.name.replace(/\.[^/.]+$/, ""), // Strip file suffix extension
      artist: 'Local Module Storage',
      coverUrl: assetCoverPath,
      lyrics: finalLyrics,
      type: 'audio',
      audioUrl: audioUrl,
      duration: 180 // Default temporal prediction, will update below
    };

    if (bufferedLyrics && bufferedLyrics.length > 0) {
      setCustomLyricName(bufferedLyricName);
    }

    setCustomSong(mockFileSong);
    setHasCustomFile(true);
    changeTrack(mockFileSong, false); // Do not autoplay uploaded music files automatically
  };

  const handleResetCustomFile = () => {
    setHasCustomFile(false);
    setCustomSong(null);
    setCustomLyricName('');
    setBufferedLyrics(null);
    setBufferedLyricName('');
    setLyricsMeta({});
    if (songs.length > 0) {
      changeTrack(songs[0]);
      setCurrentSongIndex(0);
    } else {
      changeTrack(idleSong);
      setIsPlaying(false);
    }
  };

  const handleAudioMetadataLoaded = (e: React.SyntheticEvent<HTMLAudioElement>) => {
    const loadedDuration = e.currentTarget.duration;
    if (loadedDuration && !isNaN(loadedDuration)) {
      setDuration(loadedDuration);
      if (currentSong.id === 'uploaded_file' && customSong) {
        setCustomSong({ ...customSong, duration: loadedDuration });
      }
    }
  };

  const handleSynthParamChange = (param: keyof SynthParams, value: any) => {
    setSynthParams(prev => ({
      ...prev,
      [param]: value
    }));
  };

  return (
    <div id="cyber-root-shell" className="min-h-screen mesh-container text-slate-100 flex flex-col p-4 sm:p-6 md:p-8 font-sans selection:bg-cyan-500 selection:text-[#060a12] relative overflow-hidden">
      {/* Background abstract ambient blur blobs */}
      <div className="mesh-blob blob-1" />
      <div className="mesh-blob blob-2" />
      <div className="absolute top-1/4 left-1/3 w-80 h-80 rounded-full bg-indigo-500/10 blur-[100px] pointer-events-none" />

      {/* Hidden audio frame core (permanently mounted to avoid unmount/remount connection race conditions) */}
      <audio
        ref={handleAudioMount}
        src={currentSong.type === 'audio' && currentSong.audioUrl ? currentSong.audioUrl : undefined}
        onPlay={() => {
          if (synthEngineRef.current) {
            const ctx = synthEngineRef.current.getAudioContext();
            if (ctx && ctx.state === 'suspended') {
              ctx.resume();
            }
          }
        }}
        onTimeUpdate={(e) => {
          if (currentSong.type === 'audio') {
            setCurrentTime(e.currentTarget.currentTime);
          }
        }}
        onLoadedMetadata={handleAudioMetadataLoaded}
        onEnded={() => {
          // Audio ended — stop and stay at end position
          if (audioRef.current) {
            audioRef.current.pause();
          }
          setCurrentTime(duration);
          setIsPlaying(false);
        }}
        className="hidden"
      />

      {/* 1. Header Segment with glowing glass cyber HUD */}
      <header id="main-cyber-badge" className="max-w-7xl w-full mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between border border-white/10 bg-white/[0.02] backdrop-blur-md rounded-2xl p-4 mb-6 sm:mb-8 text-xs select-none z-10">
        <div className="flex items-center space-x-3 mb-3 sm:mb-0">
          <div className="relative p-2 rounded bg-cyan-950/20 border border-cyan-500/25 flex items-center justify-center shadow-[0_0_15px_rgba(6,182,212,0.15)] animate-pulse">
            <Cpu className="w-5 h-5 text-cyan-400" />
            <div className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-cyan-400" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-sm font-bold tracking-widest text-slate-100 uppercase font-mono">AI 自由岛</h1>
              <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded border border-cyan-400/30 bg-cyan-950/30 text-cyan-400">CYBERDECK</span>
            </div>
            <p className="text-[10px] text-slate-400 font-mono tracking-wide">自由之音 · 合成器播放控制台</p>
          </div>
        </div>

        {/* HUD system stats */}
        <div className="flex items-center space-x-4 sm:space-x-6 text-[10px] font-mono text-slate-500">
          <div className="hidden md:flex items-center space-x-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>信号就绪</span>
          </div>
        </div>
      </header>

      {/* 2. Main Double-Column Layout */}
      <main id="main-content-grid" className="max-w-7xl w-full mx-auto flex flex-col gap-6 md:gap-8 flex-1 z-10">
        {/* Two-column row: cover+controls | visualizer+lyrics */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
          {/* LEFT COLUMN: Cover + Controls */}
          <section id="column-deck-left" className="lg:col-span-1 flex flex-col space-y-6">
            {/* Deck disc container with Frosted glass */}
            <div className="w-full flex justify-center glass-card rounded-2xl p-4 md:p-6 relative overflow-hidden">
              <div className="absolute top-2 left-2 flex space-x-1">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500/50" />
                <span className="w-1.5 h-1.5 rounded-full bg-yellow-500/50" />
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-500/50" />
              </div>
              <div className="absolute top-2 right-4 text-[8px] font-mono text-cyan-400/50 select-none">SIDE_A</div>

              <AlbumCover
                isPlaying={isPlaying}
                coverUrl={currentSong.coverUrl}
              />
            </div>

            {/* Interactive controls and equalizers */}
            <div className="w-full">
              <CyberDeckControls
                currentSong={currentSong}
                isPlaying={isPlaying}
                currentTime={currentTime}
                duration={duration}
                synthParams={synthParams}
                volume={volume}
                onPlayToggle={handlePlayToggle}
                onPrevSong={handlePrevSong}
                onNextSong={handleNextSong}
                onSeek={handleSeek}
                onVolumeChange={setVolume}
                onSynthParamChange={handleSynthParamChange}
                onFileUpload={handleFileUpload}
                onLyricUpload={handleLyricUpload}
                hasCustomFile={hasCustomFile}
                onResetCustomFile={handleResetCustomFile}
                customLyricName={customLyricName}
                onResetCustomLyrics={handleResetCustomLyrics}
              />
            </div>
          </section>

          {/* RIGHT COLUMN: Visualizer + Lyrics (bottom aligns with controls) */}
          <section id="column-visualizer-right" className="lg:col-span-1 flex flex-col space-y-4">
            {/* Compact horizontal spectrum bar */}
            <div className="w-full h-[72px] sm:h-[80px] shrink-0">
              <AudioVisualizer
                analyser={analyser}
                isPlaying={isPlaying}
                bassGlow={synthParams.bassGlow}
              />
            </div>

            {/* Scrolling lyrics section — fills remaining space */}
            <div className="w-full flex-1 min-h-[200px]">
              <LyricsDisplay
                lyrics={currentSong.lyrics}
                currentTime={currentTime}
                onSeekToLyric={handleSeekToLyric}
                isPlaying={isPlaying}
                meta={lyricsMeta}
              />
            </div>
          </section>
        </div>

        {/* Bottom row: Upload zone + Playlist, full width */}
        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
          {/* File upload zone */}
          <FileUploadZone
            onFileUpload={handleFileUpload}
            onLyricUpload={handleLyricUpload}
            hasCustomFile={hasCustomFile}
            currentSongTitle={currentSong.title}
            onResetCustomFile={handleResetCustomFile}
            customLyricName={customLyricName}
            onResetCustomLyrics={handleResetCustomLyrics}
          />

          {/* Playlist */}
          <div className="w-full glass-card rounded-xl p-3">
            <h3 className="text-[10px] uppercase font-mono text-slate-400 mb-2 select-none flex items-center space-x-1">
              <Disc className="w-3.5 h-3.5 text-cyan-500" />
              <span>播放列表</span>
            </h3>
            <div className="space-y-1">
              {songs.map((song, i) => {
                const isSelected = currentSong.id === song.id;
                return (
                  <button
                    key={song.id}
                    onClick={() => {
                      setCurrentSongIndex(i);
                      changeTrack(song);
                    }}
                    className={`w-full text-left py-1.5 px-3 rounded text-[11px] font-mono flex items-center justify-between outline-none transition-all ${
                      isSelected
                        ? 'bg-white/10 text-cyan-300 border border-white/10 shadow-[0_0_10px_rgba(255,255,255,0.05)]'
                        : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <span className="truncate pr-2">CH {String(i+1).padStart(2, '0')}: {song.title}</span>
                    <span className="text-[9px] text-slate-600 uppercase select-none">{song.type}</span>
                  </button>
                );
              })}
              {hasCustomFile && customSong && (
                <button
                  onClick={() => changeTrack(customSong)}
                  className={`w-full text-left py-1.5 px-3 rounded text-[11px] font-mono flex items-center justify-between outline-none transition-all ${
                    currentSong.id === 'uploaded_file'
                      ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-indigo-300 border border-transparent'
                  }`}
                >
                  <span className="truncate pr-2">CH LOCAL: {customSong.title}</span>
                  <span className="text-[9px] text-indigo-500/60 uppercase select-none">MP3_IN</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* 3. Footer Segment */}
      <footer id="footer-system-summary" className="max-w-7xl w-full mx-auto border-t border-white/5 mt-8 pt-4 text-[9px] font-mono text-slate-500 flex flex-col md:flex-row items-center justify-between space-y-2 md:space-y-0 select-none z-10Header">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            <span>{currentSong.title}</span>
          </div>
          <span>|</span>
          <span>{isPlaying ? '播放中' : '已暂停'}</span>
          <span>|</span>
          <span>{currentSong.type === 'synth' ? '合成器' : '音频流'}</span>
        </div>
        <div>
          <span>AI 自由岛 · 自由之音 © 2026</span>
        </div>
      </footer>
    </div>
  );
}
