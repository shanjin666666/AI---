import { motion } from 'motion/react';

interface AlbumCoverProps {
  isPlaying: boolean;
  coverUrl: string;
}

export function AlbumCover({ isPlaying, coverUrl }: AlbumCoverProps) {
  // Use a fallback beautiful placeholder if there is any hydration issue,
  // but we have a real generated image at /src/assets/images/liberty_island_cover_1779284663995.png.
  const resolvedCover = coverUrl || "/src/assets/images/liberty_island_cover_1779284663995.png";

  return (
    <div id="cyber-deck-cover" className="relative w-full aspect-square max-w-[280px] sm:max-w-[325px] md:max-w-[340px] flex items-center justify-center p-3 select-none">
      {/* Background neon grid shield glow */}
      <div className="absolute inset-0 rounded-full bg-cyan-900/10 blur-[30px] border border-cyan-500/10 pointer-events-none" />

      {/* Outer Stylus Arm Assembly Group */}
      <div className="absolute top-0 right-0 w-24 h-48 z-10 pointer-events-none hidden sm:block">
        {/* Needle base mount pivot */}
        <div className="absolute top-4 right-8 w-8 h-8 rounded-full bg-slate-900 border-2 border-cyan-500 flex items-center justify-center shadow-[0_0_10px_rgba(6,182,212,0.4)]">
          <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse" />
        </div>

        {/* Floating Holographic Needle Arm */}
        <motion.div
          initial={{ rotate: -25 }}
          animate={{ rotate: isPlaying ? 8 : -25 }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
          style={{ originX: "24px", originY: "4px" }}
          className="absolute top-8 right-12 w-4 h-36 origin-top right-0"
        >
          {/* Main rod */}
          <div className="w-1 h-32 bg-gradient-to-b from-cyan-500 to-indigo-500 mx-auto relative rounded-full">
            {/* Holographic glowing lines */}
            <div className="absolute top-4 left-[-2px] w-2 h-24 border-l border-cyan-400/50" />
            
            {/* Stylus head */}
            <div className="absolute bottom-0 left-[-4px] w-3 h-5 bg-slate-950 border border-cyan-400 rounded-sm flex flex-col items-center">
              {/* Laser tip glow */}
              <div className={`w-1 h-1 rounded-full ${isPlaying ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)] scale-125' : 'bg-red-500'} transition-all`} />
              <div className="w-0.5 h-2 bg-cyan-300 mt-1" />
            </div>
          </div>
        </motion.div>
      </div>

      {/* Main Disc Carousel Container */}
      <div className="relative w-full h-full flex items-center justify-center">
        {/* Holographic Radar Scanner Overlay Ring (static decorative) */}
        <div className="absolute inset-0 rounded-full border border-dashed border-cyan-500/15 animate-[spin_120s_linear_infinite]" />
        
        {/* Sweep scanner bar */}
        <div className={`absolute inset-0 rounded-full border border-t-[3px] border-r-[1px] border-t-cyan-400/40 border-r-transparent border-l-transparent border-b-transparent pointer-events-none rounded-full ${isPlaying ? 'animate-[spin_4s_linear_infinite]' : 'hidden'}`} />

        {/* Rotating Circular Body */}
        <motion.div
          animate={{ rotate: isPlaying ? 360 : 0 }}
          transition={isPlaying ? { repeat: Infinity, duration: 24, ease: "linear" } : { duration: 1 }}
          className="relative w-[95%] h-[95%] rounded-full bg-slate-950 border-[3px] border-indigo-950/80 shadow-[0_0_40px_rgba(99,102,241,0.15)] flex items-center justify-center group"
        >
          {/* Cyber Ring Grooves representing futuristic vinyl record tracks */}
          <div className="absolute inset-1 rounded-full border border-[rgba(6,182,212,0.12)]" />
          <div className="absolute inset-3 rounded-full border border-[rgba(99,102,241,0.08)]" />
          <div className="absolute inset-6 rounded-full border border-[rgba(6,182,212,0.06)]" />
          <div className="absolute inset-9 rounded-full border border-[rgba(99,102,241,0.08)]" />

          {/* Core Album image center console */}
          <div className="absolute w-[44%] h-[44%] rounded-full bg-slate-900 border-2 border-cyan-400/60 p-0.5 overflow-hidden shadow-[0_0_20px_rgba(6,182,212,0.25)] flex items-center justify-center">
            {/* Spinning center label image */}
            <img
              src={resolvedCover}
              alt="Holo Cover Art"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover rounded-full select-none pointer-events-none"
            />
            {/* Center spindel node with glow effect */}
            <div className="absolute w-4 h-4 rounded-full bg-slate-950 border border-cyan-400/50 flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
