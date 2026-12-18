import { useEffect, useRef } from "react";

interface InkCymaticOrbProps {
  colors: [string, string, string];
  isPlaying: boolean;
  analyser: AnalyserNode | null;
  size?: number;
}

export function InkCymaticOrb({
  colors,
  isPlaying,
  analyser,
  size = 220,
}: InkCymaticOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    // Avoid oversized Retina canvases; this orb is a decorative visual, not a photo.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    let animId = 0;
    let lastFrame = 0;
    let phase = Math.random() * Math.PI * 2;
    let smoothEnergy = 0;
    let disposed = false;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;

    const renderFrame = () => {
      phase += 0.018 + smoothEnergy * 0.06;

      let rawEnergy = 0;
      let bassEnergy = 0;
      if (isPlaying && analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < 72; i++) {
          // Give the speech-presence band a little more influence than deep bass.
          sum += (freqData[i] || 0) * (i < 28 ? 1.18 : 0.88);
        }
        rawEnergy = Math.min(1, sum / (72 * 255));

        let bassSum = 0;
        for (let i = 0; i < 14; i++) {
          bassSum += freqData[i] || 0;
        }
        bassEnergy = bassSum / (14 * 255);
      } else if (isPlaying) {
        rawEnergy = 0.25 + 0.15 * Math.sin(phase * 3);
        bassEnergy = rawEnergy;
      }

      // Fast attack and gentle release make the orb follow syllables without jitter.
      const response = rawEnergy > smoothEnergy ? 0.34 : 0.13;
      smoothEnergy += (rawEnergy - smoothEnergy) * response;

      const cx = size / 2;
      const cy = size / 2;
      const radius = size / 2;

      ctx.clearRect(0, 0, size, size);
      ctx.save();

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      // Deep dark water base
      ctx.fillStyle = "#08090d";
      ctx.fillRect(0, 0, size, size);

      // Swirling ink-in-water plumes
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 6; i++) {
        const angle = phase * (i % 2 === 0 ? 0.9 : -0.75) + (i * Math.PI) / 3;
        const drift = radius * (0.24 + 0.14 * Math.sin(phase * 1.3 + i)) + smoothEnergy * 34;
        const bx = cx + Math.cos(angle) * drift;
        const by = cy + Math.sin(angle * 1.15) * drift;
        const blobRadius = radius * (0.58 + 0.12 * Math.cos(phase + i)) + smoothEnergy * 46;

        const grad = ctx.createRadialGradient(bx, by, blobRadius * 0.05, bx, by, blobRadius);
        grad.addColorStop(0, colors[i % colors.length]);
        grad.addColorStop(0.55, colors[(i + 1) % colors.length] + "99");
        grad.addColorStop(1, "rgba(0,0,0,0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bx, by, blobRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cymatic water-vibration interference rings when voice speaks
      const ringCount = 5;
      for (let r = 1; r <= ringCount; r++) {
        const baseR = (radius / (ringCount + 0.5)) * r;
        const rippleOffset = Math.sin(phase * 4 - r * 1.4) * (2 + smoothEnergy * 23);
        const lobes = 4 + (r % 3) * 2;
        const waveAmp = 1.8 + (smoothEnergy * 22 + bassEnergy * 10);

        ctx.beginPath();
        const steps = 90;
        for (let s = 0; s <= steps; s++) {
          const theta = (s / steps) * Math.PI * 2;
          const harmonic =
            Math.sin(theta * lobes + phase * 3.5) * waveAmp +
            Math.cos(theta * (lobes + 2) - phase * 2.5) * (waveAmp * 0.5);
          const dist = Math.max(4, baseR + rippleOffset + harmonic);
          const px = cx + Math.cos(theta) * dist;
          const py = cy + Math.sin(theta) * dist;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();

        ctx.strokeStyle =
          "rgba(255, 255, 255, " + (0.10 + smoothEnergy * 0.52).toFixed(3) + ")";
        ctx.lineWidth = 1 + smoothEnergy * 1.8;
        ctx.stroke();
      }

      // Glossy glass sphere rim highlight
      ctx.globalCompositeOperation = "source-over";
      const rim = ctx.createRadialGradient(
        cx - radius * 0.25,
        cy - radius * 0.3,
        radius * 0.1,
        cx,
        cy,
        radius,
      );
      rim.addColorStop(0, "rgba(255,255,255,0.22)");
      rim.addColorStop(0.65, "rgba(255,255,255,0.02)");
      rim.addColorStop(1, "rgba(0,0,0,0.55)");
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, size, size);

      ctx.restore();
    };

    const tick = (timestamp: number) => {
      animId = 0;
      if (disposed || document.hidden || !isPlaying) return;

      // One active orb at 30fps is enough for smooth voice-reactive motion.
      if (timestamp - lastFrame >= 32) {
        lastFrame = timestamp;
        renderFrame();
      }
      animId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (isPlaying && !reducedMotion && !document.hidden && !animId) {
        lastFrame = 0;
        animId = window.requestAnimationFrame(tick);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (animId) window.cancelAnimationFrame(animId);
        animId = 0;
      } else {
        start();
      }
    };

    const handleMotionPreference = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        if (animId) window.cancelAnimationFrame(animId);
        animId = 0;
        renderFrame();
      } else {
        start();
      }
    };

    // Preview orbs are painted once and then stay still, instead of running idle RAF loops.
    renderFrame();
    if (isPlaying) start();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    motionQuery.addEventListener?.("change", handleMotionPreference);

    return () => {
      disposed = true;
      if (animId) window.cancelAnimationFrame(animId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      motionQuery.removeEventListener?.("change", handleMotionPreference);
    };
  }, [colors, isPlaying, analyser, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className="block rounded-full"
    />
  );
}
