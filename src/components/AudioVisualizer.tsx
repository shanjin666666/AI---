import { useEffect, useRef } from 'react';

interface AudioVisualizerProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  bassGlow: number;
}

export function AudioVisualizer({ analyser, isPlaying, bassGlow }: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (let entry of entries) {
        const { width, height } = entry.contentRect;
        canvas.width = width * window.devicePixelRatio;
        canvas.height = height * window.devicePixelRatio;
        ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
      }
    });

    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    const bufferLength = analyser ? analyser.frequencyBinCount : 128;
    const dataArray = new Uint8Array(bufferLength);

    // Smooth energy history for reactive bars
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let phase = 0;

    const render = () => {
      const width = canvas.width / window.devicePixelRatio;
      const height = canvas.height / window.devicePixelRatio;

      if (width < 1 || height < 1) {
        animationRef.current = requestAnimationFrame(render);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      // Fetch audio data
      let bass = 0, mid = 0, high = 0;
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(dataArray);
        for (let i = 0; i < 10; i++) bass += dataArray[i];
        bass /= 10;
        for (let i = 10; i < 50; i++) mid += dataArray[i];
        mid /= 40;
        for (let i = 50; i < bufferLength; i++) high += dataArray[i];
        high /= (bufferLength - 50);
      } else {
        const t = Date.now() * 0.001;
        bass = 12 + Math.sin(t * 0.8) * 4;
        mid = 8 + Math.cos(t * 0.6) * 3;
        high = 6 + Math.sin(t * 1.1) * 2;
      }

      const bassNorm = bass / 255;
      const midNorm = mid / 255;
      const highNorm = high / 255;
      const energy = bassNorm * 0.5 + midNorm * 0.35 + highNorm * 0.15;
      const glowBoost = 1 + (bassGlow / 100) * bassNorm;

      // Smooth values
      smoothBass += (bassNorm - smoothBass) * 0.15;
      smoothMid += (midNorm - smoothMid) * 0.15;
      smoothHigh += (highNorm - smoothHigh) * 0.15;
      phase += isPlaying ? 0.04 + smoothBass * 0.08 : 0.006;

      const barCount = 48;
      const barGap = 2;
      const totalGap = barGap * (barCount - 1);
      const barWidth = Math.max(2, (width - totalGap) / barCount);
      const maxBarHeight = height * 0.85;
      const minBarHeight = 2;

      // Background subtle glow
      const bgGrad = ctx.createRadialGradient(
        width / 2, height / 2, Math.max(0.1, width * 0.1),
        width / 2, height / 2, Math.max(0.2, width * 0.6)
      );
      bgGrad.addColorStop(0, `rgba(6, 182, 212, ${0.02 + energy * 0.06})`);
      bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Draw frequency bars
      for (let i = 0; i < barCount; i++) {
        const binIdx = Math.floor((i / barCount) * bufferLength * 0.7);
        const rawVal = (analyser && isPlaying)
          ? dataArray[binIdx] / 255
          : (0.04 + Math.sin(i * 0.25 + phase) * 0.02);

        // Add wave modulation for organic feel
        const wave = Math.sin(i * 0.15 + phase * 2) * 0.08;
        const val = Math.max(0, Math.min(1, rawVal + wave));

        const barH = Math.max(minBarHeight, val * maxBarHeight * glowBoost);
        const x = i * (barWidth + barGap);
        const y = (height - barH) / 2;

        // Color gradient per bar: cyan -> indigo based on position & value
        const hue = 180 + (i / barCount) * 40 + val * 20;
        const saturation = 75 + val * 20;
        const lightness = 50 + val * 15;

        // Glow
        ctx.shadowBlur = 4 + val * 8 * glowBoost;
        ctx.shadowColor = `hsla(${hue}, ${saturation}%, ${lightness}%, 0.6)`;

        // Bar gradient
        const barGrad = ctx.createLinearGradient(x, y, x, y + barH);
        barGrad.addColorStop(0, `hsla(${hue}, ${saturation}%, ${lightness + 10}%, ${0.5 + val * 0.5})`);
        barGrad.addColorStop(0.5, `hsla(${hue}, ${saturation}%, ${lightness}%, ${0.7 + val * 0.3})`);
        barGrad.addColorStop(1, `hsla(${hue}, ${saturation}%, ${lightness + 10}%, ${0.5 + val * 0.5})`);

        ctx.fillStyle = barGrad;
        ctx.fillRect(x, y, barWidth, barH);
      }

      ctx.shadowBlur = 0;

      // Thin center line
      ctx.strokeStyle = `rgba(6, 182, 212, ${0.06 + energy * 0.12})`;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      // HUD text
      ctx.fillStyle = 'rgba(34, 211, 238, 0.12)';
      ctx.font = '7px monospace';
      ctx.fillText(`FREQ_PEAK: ${Math.round(bass * 1.2)}Hz`, 6, 10);
      ctx.textAlign = 'right';
      ctx.fillText(`ENERGY: ${(energy * 100).toFixed(1)}%`, width - 6, 10);
      ctx.textAlign = 'left';

      animationRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      resizeObserver.disconnect();
    };
  }, [analyser, isPlaying, bassGlow]);

  return (
    <div id="visualizer-container" className="relative w-full h-full glass-card rounded-xl overflow-hidden flex justify-center items-center">
      <canvas ref={canvasRef} className="w-full h-full absolute inset-0 block" />
      <div className="absolute top-2 left-3 flex items-center space-x-1.5 px-1.5 py-0.5 rounded border border-white/10 bg-white/[0.04] text-[8px] font-mono text-cyan-400 select-none">
        <span className={`w-1 h-1 rounded-full ${isPlaying ? 'bg-cyan-500 animate-pulse' : 'bg-slate-600'}`}></span>
        <span>{isPlaying ? 'SPECTRUM: LIVE' : 'SPECTRUM: IDLE'}</span>
      </div>
    </div>
  );
}
