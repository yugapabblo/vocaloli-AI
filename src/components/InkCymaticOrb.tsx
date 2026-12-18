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
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    let animId = 0;
    let phase = Math.random() * Math.PI * 2;
    let smoothEnergy = 0;

    const render = () => {
      phase += 0.018 + smoothEnergy * 0.06;

      let rawEnergy = 0;
      let bassEnergy = 0;
      if (isPlaying && analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < 48; i++) {
          sum += freqData[i] || 0;
        }
        rawEnergy = sum / (48 * 255);

        let bassSum = 0;
        for (let i = 0; i < 10; i++) {
          bassSum += freqData[i] || 0;
        }
        bassEnergy = bassSum / (10 * 255);
      } else if (isPlaying) {
        rawEnergy = 0.25 + 0.15 * Math.sin(phase * 3);
        bassEnergy = rawEnergy;
      }

      smoothEnergy += (rawEnergy - smoothEnergy) * 0.22;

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
        const drift = radius * (0.24 + 0.14 * Math.sin(phase * 1.3 + i)) + smoothEnergy * 24;
        const bx = cx + Math.cos(angle) * drift;
        const by = cy + Math.sin(angle * 1.15) * drift;
        const blobRadius = radius * (0.58 + 0.12 * Math.cos(phase + i)) + smoothEnergy * 32;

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
        const rippleOffset = Math.sin(phase * 4 - r * 1.4) * (2 + smoothEnergy * 16);
        const lobes = 4 + (r % 3) * 2;
        const waveAmp = 1.2 + (smoothEnergy + bassEnergy) * 11;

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
          "rgba(255, 255, 255, " + (0.08 + smoothEnergy * 0.42).toFixed(3) + ")";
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
      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(animId);
  }, [colors, isPlaying, analyser, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className="block rounded-full"
    />
  );
}
