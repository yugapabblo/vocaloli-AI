import { useEffect, useRef } from "react";

interface InkCymaticOrbProps {
  colors: [string, string, string];
  isPlaying: boolean;
  analyser: AnalyserNode | null;
  size?: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const toRgb = (hex: string): [number, number, number] => {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const rgba = (color: string, alpha: number) => {
  const [r, g, b] = toRgb(color);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
};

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

    // Keep the rendering crisp without allocating an unnecessarily large canvas.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const frequencyData = analyser
      ? new Uint8Array(analyser.frequencyBinCount)
      : null;
    const waveformData = analyser
      ? new Uint8Array(analyser.fftSize)
      : null;

    // A tiny reusable noise tile gives the colour fields the fine, powdery texture
    // visible in the reference, without generating noise across every pixel/frame.
    const grainCanvas = document.createElement("canvas");
    grainCanvas.width = 112;
    grainCanvas.height = 112;
    const grainCtx = grainCanvas.getContext("2d");
    let grainPattern: CanvasPattern | null = null;
    if (grainCtx) {
      const grain = grainCtx.createImageData(grainCanvas.width, grainCanvas.height);
      for (let i = 0; i < grain.data.length; i += 4) {
        const shade = 118 + Math.floor(Math.random() * 120);
        grain.data[i] = shade;
        grain.data[i + 1] = shade;
        grain.data[i + 2] = shade;
        grain.data[i + 3] = 48;
      }
      grainCtx.putImageData(grain, 0, 0);
      grainPattern = ctx.createPattern(grainCanvas, "repeat");
    }

    let animationId = 0;
    let disposed = false;
    let lastFrameTime = 0;
    let phase = Math.random() * Math.PI * 2;
    let smoothEnergy = 0;
    let smoothBass = 0;
    let smoothHigh = 0;
    let previousEnergy = 0;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;

    const averageBand = (data: Uint8Array, start: number, end: number) => {
      const first = clamp(start, 0, data.length - 1);
      const last = clamp(end, first + 1, data.length);
      let total = 0;
      for (let i = first; i < last; i += 1) total += data[i] || 0;
      return total / Math.max(1, last - first) / 255;
    };

    const drawFluidBlob = (
      x: number,
      y: number,
      radiusX: number,
      radiusY: number,
      color: string,
      blobPhase: number,
      strength: number,
      seed: number,
    ) => {
      const steps = 72;
      ctx.beginPath();

      for (let i = 0; i <= steps; i += 1) {
        const angle = (i / steps) * Math.PI * 2;
        const contour =
          Math.sin(angle * 2 + blobPhase * 0.74 + seed) * 0.052 +
          Math.sin(angle * 3 - blobPhase * 0.53 + seed * 1.7) * 0.032 +
          Math.sin(angle * 5 + blobPhase * 0.36 + seed * 2.3) * 0.018 +
          Math.sin(angle * 3 - blobPhase * 1.45 + seed) *
            (0.018 + strength * 0.075);
        const distance = 1 + contour;
        const px = x + Math.cos(angle) * radiusX * distance;
        const py = y + Math.sin(angle) * radiusY * distance;

        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }

      ctx.closePath();

      const spread = Math.max(radiusX, radiusY) * 1.18;
      const gradient = ctx.createRadialGradient(
        x - radiusX * 0.2,
        y - radiusY * 0.2,
        1,
        x,
        y,
        spread,
      );
      gradient.addColorStop(0, rgba(color, 0.76));
      gradient.addColorStop(0.34, rgba(color, 0.48));
      gradient.addColorStop(0.7, rgba(color, 0.19));
      gradient.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = gradient;
      ctx.fill();
    };

    const renderFrame = (timestamp: number) => {
      const delta = lastFrameTime
        ? clamp((timestamp - lastFrameTime) / 1000, 0, 0.05)
        : 1 / 60;
      lastFrameTime = timestamp;

      let rawEnergy = 0;
      let rawBass = 0;
      let rawHigh = 0;

      if (isPlaying && analyser && frequencyData && waveformData) {
        analyser.getByteFrequencyData(frequencyData);
        analyser.getByteTimeDomainData(waveformData);

        let squareTotal = 0;
        for (let i = 0; i < waveformData.length; i += 1) {
          const sample = ((waveformData[i] || 128) - 128) / 128;
          squareTotal += sample * sample;
        }

        const rms = Math.sqrt(squareTotal / waveformData.length);
        rawBass = averageBand(frequencyData, 1, 9);
        const speechBand = averageBand(frequencyData, 9, 52);
        rawHigh = averageBand(frequencyData, 52, 116);

        // Time-domain energy follows syllables; the spectral bands add vocal warmth
        // and brightness so a quiet consonant is not treated like silence.
        rawEnergy = clamp(rms * 3.35 + speechBand * 0.38 + rawHigh * 0.16, 0, 1);
      } else if (isPlaying) {
        rawEnergy = 0.12 + Math.sin(phase * 2.4) * 0.035;
        rawBass = rawEnergy * 0.72;
        rawHigh = rawEnergy * 0.55;
      }

      const attack = 1 - Math.exp(-delta * 19);
      const release = 1 - Math.exp(-delta * 5.4);
      const energyResponse = rawEnergy > smoothEnergy ? attack : release;
      smoothEnergy += (rawEnergy - smoothEnergy) * energyResponse;
      smoothBass += (rawBass - smoothBass) * (rawBass > smoothBass ? attack : release);
      smoothHigh += (rawHigh - smoothHigh) * (rawHigh > smoothHigh ? attack : release);

      const vocalImpact = clamp((smoothEnergy - previousEnergy) * 4.2, 0, 1);
      previousEnergy = smoothEnergy;
      phase += delta * (0.72 + smoothEnergy * 2.15);

      const center = size / 2;
      const radius = size * 0.495;
      const movement = isPlaying ? 1 : 0.34;
      const pulse = smoothEnergy * movement;
      const drift = phase * (0.3 + movement * 0.34);

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(center, center, radius, 0, Math.PI * 2);
      ctx.clip();

      // A continuous palette base keeps the sphere rich even between syllables.
      const base = ctx.createLinearGradient(
        center - radius * 0.9,
        center - radius * 0.82,
        center + radius * 0.92,
        center + radius * 0.9,
      );
      base.addColorStop(0, colors[0]);
      base.addColorStop(0.48, colors[1]);
      base.addColorStop(1, colors[2]);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, size, size);

      // Broad, overlapping colour currents create the soft liquid surface.
      // Each field moves on a different path and subtly changes shape with speech.
      ctx.globalCompositeOperation = "screen";
      const fields = [
        {
          angle: drift * 0.82 + 0.2,
          distance: 0.28,
          rx: 0.78,
          ry: 0.62,
          color: colors[0],
          seed: 0.4,
        },
        {
          angle: -drift * 0.66 + 2.25,
          distance: 0.3,
          rx: 0.72,
          ry: 0.76,
          color: colors[1],
          seed: 1.8,
        },
        {
          angle: drift * 0.48 + 4.4,
          distance: 0.26,
          rx: 0.68,
          ry: 0.66,
          color: colors[2],
          seed: 3.1,
        },
        {
          angle: -drift * 0.92 + 5.3,
          distance: 0.34,
          rx: 0.52,
          ry: 0.7,
          color: colors[0],
          seed: 4.6,
        },
      ];

      fields.forEach((field, index) => {
        const orbitalDistance =
          radius * (field.distance + pulse * (0.035 + index * 0.009));
        const x =
          center +
          Math.cos(field.angle) * orbitalDistance +
          Math.sin(drift * 0.5 + index) * radius * 0.07;
        const y =
          center +
          Math.sin(field.angle * 1.12) * orbitalDistance * 0.78 +
          Math.cos(drift * 0.43 + index * 1.6) * radius * 0.055;
        const swell = 1 + pulse * (0.09 + smoothBass * 0.11) + vocalImpact * 0.045;
        drawFluidBlob(
          x,
          y,
          radius * field.rx * swell,
          radius * field.ry * (1 + pulse * 0.08 + smoothHigh * 0.07),
          field.color,
          phase * (index % 2 === 0 ? 1 : -0.84),
          pulse,
          field.seed,
        );
      });

      // Soft moving highlights make the currents feel illuminated from within.
      const highlightX =
        center + Math.cos(drift * 0.72 + 1.4) * radius * (0.24 + smoothHigh * 0.1);
      const highlightY =
        center + Math.sin(drift * 0.58 + 2.1) * radius * (0.22 + smoothBass * 0.08);
      const highlight = ctx.createRadialGradient(
        highlightX - radius * 0.12,
        highlightY - radius * 0.1,
        1,
        highlightX,
        highlightY,
        radius * (0.74 + pulse * 0.18),
      );
      highlight.addColorStop(0, `rgba(255, 255, 255, ${0.17 + pulse * 0.12})`);
      highlight.addColorStop(0.42, `rgba(255, 255, 255, ${0.075 + pulse * 0.07})`);
      highlight.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = highlight;
      ctx.fillRect(0, 0, size, size);

      // A broad, faint shadow near the edge gives the bubble its spherical depth.
      ctx.globalCompositeOperation = "multiply";
      const vignette = ctx.createRadialGradient(
        center - radius * 0.12,
        center - radius * 0.16,
        radius * 0.38,
        center,
        center,
        radius * 1.04,
      );
      vignette.addColorStop(0, "rgba(255, 255, 255, 1)");
      vignette.addColorStop(0.74, "rgba(255, 255, 255, 0.94)");
      vignette.addColorStop(1, "rgba(30, 20, 42, 0.72)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, size, size);

      // Fine, low-contrast grain sits over the gradients like a textured lens.
      if (grainPattern) {
        ctx.globalCompositeOperation = "soft-light";
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = grainPattern;
        ctx.fillRect(0, 0, size, size);
        ctx.globalAlpha = 1;
      }

      // Subtle outer edge light; no hard rings or equalizer outlines.
      ctx.globalCompositeOperation = "screen";
      ctx.beginPath();
      ctx.arc(center, center, radius - 0.7, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.restore();
    };

    const tick = (timestamp: number) => {
      animationId = 0;
      if (disposed || document.hidden || !isPlaying || reducedMotion) return;
      renderFrame(timestamp);
      animationId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (!disposed && isPlaying && !reducedMotion && !document.hidden && !animationId) {
        lastFrameTime = 0;
        animationId = window.requestAnimationFrame(tick);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (animationId) window.cancelAnimationFrame(animationId);
        animationId = 0;
      } else {
        start();
      }
    };

    const handleMotionPreference = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        if (animationId) window.cancelAnimationFrame(animationId);
        animationId = 0;
        renderFrame(performance.now());
      } else {
        start();
      }
    };

    // Side bubbles are painted once; only the selected, speaking bubble animates.
    renderFrame(performance.now());
    start();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    motionQuery.addEventListener?.("change", handleMotionPreference);

    return () => {
      disposed = true;
      if (animationId) window.cancelAnimationFrame(animationId);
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
