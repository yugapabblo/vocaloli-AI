import { useEffect, useRef } from "react";

interface Pulse {
  startedAt: number;
  duration: number;
  strength: number;
}

type VoiceStateEvent = CustomEvent<{ active: boolean }>;
type VoicePaletteEvent = CustomEvent<{ colors: [string, string, string] }>;

function colorWithAlpha(hex: string, alpha: number) {
  const value = hex.replace("#", "");
  const parsed = Number.parseInt(value, 16);
  if (!/^[\da-f]{6}$/i.test(value) || !Number.isFinite(parsed)) {
    return `rgba(129, 140, 248, ${alpha})`;
  }
  const red = (parsed >> 16) & 255;
  const green = (parsed >> 8) & 255;
  const blue = parsed & 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function createThud(context: AudioContext, startAt: number, intensity = 1) {
  const now = startAt;
  const oscillator = context.createOscillator();
  const bodyGain = context.createGain();
  const lowPass = context.createBiquadFilter();
  const textureOscillator = context.createOscillator();
  const textureGain = context.createGain();
  const textureFilter = context.createBiquadFilter();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(96, now);
  oscillator.frequency.exponentialRampToValueAtTime(48, now + 0.29);

  lowPass.type = "lowpass";
  lowPass.frequency.setValueAtTime(178, now);
  lowPass.Q.value = 0.58;

  textureOscillator.type = "sine";
  textureOscillator.frequency.setValueAtTime(142, now);
  textureOscillator.frequency.exponentialRampToValueAtTime(88, now + 0.18);
  textureFilter.type = "lowpass";
  textureFilter.frequency.setValueAtTime(230, now);
  textureFilter.Q.value = 0.5;

  bodyGain.gain.setValueAtTime(0.0001, now);
  bodyGain.gain.exponentialRampToValueAtTime(0.22 * intensity, now + 0.024);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.43);
  textureGain.gain.setValueAtTime(0.0001, now);
  textureGain.gain.exponentialRampToValueAtTime(0.045 * intensity, now + 0.018);
  textureGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);

  oscillator.connect(lowPass);
  lowPass.connect(bodyGain);
  bodyGain.connect(context.destination);
  textureOscillator.connect(textureFilter);
  textureFilter.connect(textureGain);
  textureGain.connect(context.destination);

  oscillator.start(now);
  oscillator.stop(now + 0.44);
  textureOscillator.start(now);
  textureOscillator.stop(now + 0.21);
}

const VOICE_PREVIEW_SELECTOR = [
  "[data-no-click-thud]",
  "[data-voice-preview]",
  "[data-voice-demo]",
  "[data-voice-review]",
  "[data-audio-preview]",
  '[data-testid*="voice-preview" i]',
  '[data-testid*="voice-demo" i]',
  '[data-testid*="voice-review" i]',
  '[class*="voice-preview" i]',
  '[class*="voice-demo" i]',
  '[class*="voice-review" i]',
  '[class*="voice-sample" i]',
  '[class*="voice-card" i]',
].join(", ");

function isVoicePreviewControl(control: HTMLElement) {
  if (control.closest(VOICE_PREVIEW_SELECTOR) || control.closest("audio, video")) return true;

  const describesVoicePreview = (value: string) =>
    /\b(?:voice|clone|cloned|generated\s+voice)\b/i.test(value) &&
    /\b(?:play|playback|listen|preview|review|demo|sample)\b/i.test(value);

  const controlDescription = [
    control.getAttribute("aria-label"),
    control.getAttribute("title"),
    control.getAttribute("data-testid"),
    control.getAttribute("data-action"),
    control.innerText,
  ].filter(Boolean).join(" ");

  if (describesVoicePreview(controlDescription)) return true;

  let ancestor = control.parentElement;
  for (let depth = 0; ancestor && depth < 4; depth += 1) {
    if (ancestor.matches("main, body, html")) break;
    if (ancestor.querySelector("audio, video, [data-audio-player]")) return true;
    const containerText = (ancestor.innerText || ancestor.textContent || "").trim();
    if (containerText.length <= 900 && describesVoicePreview(containerText)) return true;
    ancestor = ancestor.parentElement;
  }

  return false;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function VocalChordBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pulsesRef = useRef<Pulse[]>([]);
  const voiceActiveRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const paletteRef = useRef<[string, string, string]>(["#38bdf8", "#818cf8", "#c084fc"]);
  const paletteFromRef = useRef<[string, string, string]>(["#38bdf8", "#818cf8", "#c084fc"]);
  const paletteStartedAtRef = useRef(0);
  const lastButtonSoundRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !ctx) return;

    let width = Math.max(1, window.innerWidth);
    let height = Math.max(1, window.innerHeight);
    let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.05);
    let animationFrame = 0;
    let lastFrameTime = 0;
    let voiceIntensity = 0;
    let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let disposed = false;

    const dust = Array.from({ length: 34 }, (_, index) => {
      const seed = index + 1;
      return {
        x: ((seed * 0.61803398875) % 1),
        y: ((seed * 0.754877666) % 1),
        speed: 0.012 + ((seed * 0.037) % 0.025),
        radius: 0.55 + ((seed * 0.41) % 1.35),
        phase: seed * 2.17,
      };
    });

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.05);
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      requestDraw();
    };

    const getPulseEnergy = (normalizedX: number, now: number) => {
      let energy = 0;
      for (const pulse of pulsesRef.current) {
        const progress = reducedMotion
          ? 0.48
          : clamp((now - pulse.startedAt) / pulse.duration, 0, 1);
        const front = -0.12 + progress * 1.24;
        const distance = normalizedX - front;
        const wave = Math.exp(-(distance * distance) / (2 * 0.062 * 0.062));
        const echoDistance = normalizedX - (front - 0.16);
        const echo = 0.36 * Math.exp(-(echoDistance * echoDistance) / (2 * 0.09 * 0.09));
        energy = Math.max(energy, (wave + echo) * pulse.strength);
      }
      return energy;
    };

    const waveY = (
      normalizedX: number,
      bandIndex: number,
      seconds: number,
      intensity: number,
      pulseEnergy: number,
    ) => {
      const band = [0.405, 0.515, 0.625][bandIndex];
      const baseAmplitude = height * [0.047, 0.072, 0.052][bandIndex];
      const phase = [1.9, 0.15, 3.35][bandIndex];
      const speed = [0.48, 0.66, -0.42][bandIndex];
      const envelope = 0.42 + 0.58 * Math.pow(Math.sin(Math.PI * normalizedX), 0.72);
      const primary = Math.sin(normalizedX * Math.PI * 3.15 - seconds * speed + phase);
      const secondary = Math.sin(normalizedX * Math.PI * 6.7 + seconds * speed * 0.68 + phase * 1.31) * 0.27;
      const detail = Math.sin(normalizedX * Math.PI * 11.4 - seconds * speed * 1.16 + phase * 0.73) * 0.105;
      const travelling = Math.sin(normalizedX * Math.PI * 8.2 - seconds * 1.55 + phase) * pulseEnergy * 0.42;
      const activeScale = 1 + intensity * 1.25;
      const pulseLift = Math.sin(normalizedX * Math.PI * 12 - seconds * 2.1) * pulseEnergy * height * 0.026;
      return height * band + (primary + secondary + detail + travelling) * baseAmplitude * activeScale * envelope + pulseLift;
    };

    const paletteAt = (normalizedX: number, now: number): [string, string, string] => {
      const elapsed = now - paletteStartedAtRef.current;
      if (paletteStartedAtRef.current === 0 || elapsed >= 1320) return paletteRef.current;
      const progress = clamp(elapsed / 1320, 0, 1);
      const front = -0.12 + progress * 1.24;
      const local = clamp((front - normalizedX + 0.075) / 0.15, 0, 1);
      const blend = local * local * (3 - 2 * local);
      const toRgb = (hex: string) => {
        const value = Number.parseInt(hex.slice(1), 16);
        return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
      };
      const from = paletteFromRef.current;
      const to = paletteRef.current;
      return from.map((oldColor, index) => {
        const a = toRgb(oldColor);
        const b = toRgb(to[index]);
        const rgb = a.map((channel, i) => Math.round(channel + (b[i] - channel) * blend));
        return "#" + rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("");
      }) as [string, string, string];
    };

    const makeGradient = (now: number) => {
      const gradient = ctx.createLinearGradient(0, height * 0.3, width, height * 0.72);
      const stops: Array<[number, number]> = [[0, 0], [0.27, 0.27], [0.56, 0.56], [0.79, 0.79], [1, 1]];
      for (const [stop, x] of stops) {
        const [first, middle, last] = paletteAt(x, now);
        const color = stop < 0.14 || stop > 0.9 ? first : stop < 0.43 || stop > 0.68 ? middle : last;
        gradient.addColorStop(stop, color);
      }
      return gradient;
    };

    const drawBackgroundHaze = (seconds: number, intensity: number) => {
      const [first, middle, last] = paletteRef.current;
      ctx.save();
      ctx.globalCompositeOperation = "screen";

      const hazeX1 = width * (0.31 + Math.sin(seconds * 0.075) * 0.055);
      const hazeY1 = height * (0.49 + Math.cos(seconds * 0.09) * 0.045);
      const haze1 = ctx.createRadialGradient(hazeX1, hazeY1, 0, hazeX1, hazeY1, Math.max(width, height) * 0.48);
      haze1.addColorStop(0, colorWithAlpha(first, 0.11 + intensity * 0.075));
      haze1.addColorStop(0.5, colorWithAlpha(middle, 0.045));
      haze1.addColorStop(1, colorWithAlpha(first, 0));
      ctx.fillStyle = haze1;
      ctx.fillRect(0, 0, width, height);

      const hazeX2 = width * (0.72 + Math.cos(seconds * 0.062) * 0.06);
      const hazeY2 = height * (0.55 + Math.sin(seconds * 0.082) * 0.055);
      const haze2 = ctx.createRadialGradient(hazeX2, hazeY2, 0, hazeX2, hazeY2, Math.max(width, height) * 0.4);
      haze2.addColorStop(0, colorWithAlpha(last, 0.10 + intensity * 0.075));
      haze2.addColorStop(0.52, colorWithAlpha(middle, 0.035));
      haze2.addColorStop(1, colorWithAlpha(last, 0));
      ctx.fillStyle = haze2;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    };

    const drawDust = (seconds: number, intensity: number) => {
      const dustColor = paletteRef.current[1];
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const particle of dust) {
        const x = ((particle.x + seconds * particle.speed) % 1) * width;
        const y = particle.y * height + Math.sin(seconds * 0.22 + particle.phase) * 10;
        const twinkle = 0.5 + 0.5 * Math.sin(seconds * 0.72 + particle.phase);
        const alpha = (0.035 + twinkle * 0.065 + intensity * 0.045) * (0.5 + particle.radius * 0.25);
        ctx.beginPath();
        ctx.fillStyle = colorWithAlpha(dustColor, alpha);
        ctx.arc(x, y, particle.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawRibbon = (
      bandIndex: number,
      seconds: number,
      intensity: number,
      gradient: CanvasGradient,
      now: number,
    ) => {
      const isMain = bandIndex === 1;
      const samples = Math.max(96, Math.min(156, Math.round(width / 10)));
      const halfWidth = isMain ? 17 + intensity * 8 : 6.5 + intensity * 3.5;
      const points: Array<{ x: number; y: number; energy: number }> = [];

      for (let i = 0; i <= samples; i += 1) {
        const nx = i / samples;
        const energy = getPulseEnergy(nx, now);
        points.push({
          x: nx * width,
          y: waveY(nx, bandIndex, seconds, intensity, energy),
          energy,
        });
      }

      ctx.save();
      ctx.globalCompositeOperation = "screen";

      // A translucent, filled silk ribbon gives the wave real body instead of thin equalizer lines.
      ctx.beginPath();
      points.forEach((point, index) => {
        const offset = Math.sin(index / samples * Math.PI * 5 + seconds * 0.65 + bandIndex) * halfWidth * 0.17;
        const y = point.y - halfWidth + offset;
        if (index === 0) ctx.moveTo(point.x, y);
        else ctx.lineTo(point.x, y);
      });
      for (let i = points.length - 1; i >= 0; i -= 1) {
        const point = points[i];
        const offset = Math.sin(i / samples * Math.PI * 5 + seconds * 0.65 + bandIndex) * halfWidth * 0.17;
        ctx.lineTo(point.x, point.y + halfWidth + offset);
      }
      ctx.closePath();
      const [first, middle, last] = paletteAt(0.5, now);
      const fillGradient = ctx.createLinearGradient(0, height * 0.3, 0, height * 0.72);
      fillGradient.addColorStop(0, colorWithAlpha(first, isMain ? 0.055 : 0.025));
      fillGradient.addColorStop(0.48, colorWithAlpha(middle, isMain ? 0.19 : 0.065));
      fillGradient.addColorStop(1, colorWithAlpha(last, isMain ? 0.045 : 0.022));
      ctx.fillStyle = fillGradient;
      ctx.globalAlpha = isMain ? 0.94 : 0.72;
      ctx.fill();

      // Broad atmospheric bloom underneath each ribbon.
      ctx.beginPath();
      points.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.strokeStyle = gradient;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowColor = isMain ? middle : first;
      ctx.shadowBlur = isMain ? 54 + intensity * 20 : 30;
      ctx.lineWidth = isMain ? 44 + intensity * 14 : 22;
      ctx.globalAlpha = isMain ? 0.29 + intensity * 0.09 : 0.095;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Fine filaments create the layered, woven look seen in high-end generative audio art.
      const strandCount = isMain ? 15 : 7;
      for (let strand = 0; strand < strandCount; strand += 1) {
        const normalized = strand / Math.max(1, strandCount - 1) - 0.5;
        const offset = normalized * halfWidth * 1.72;
        ctx.beginPath();
        points.forEach((point, index) => {
          const nx = index / samples;
          const contour = Math.sin(nx * Math.PI * 5.4 + seconds * (isMain ? 0.5 : 0.38) + strand * 0.16) * (isMain ? 2.4 : 1.2);
          const y = point.y + offset + contour;
          if (index === 0) ctx.moveTo(point.x, y);
          else ctx.lineTo(point.x, y);
        });
        ctx.strokeStyle = gradient;
        ctx.lineWidth = strand === Math.floor(strandCount / 2) ? (isMain ? 2.4 : 1.2) : (isMain ? 0.92 : 0.68);
        ctx.globalAlpha = isMain
          ? (strand === Math.floor(strandCount / 2) ? 0.78 + intensity * 0.12 : 0.19 + intensity * 0.12)
          : 0.13 + intensity * 0.07;
        ctx.stroke();
      }

      // A moving highlight travels along the centre line during interaction or speech.
      if (isMain) {
        for (let i = 0; i < 8; i += 1) {
          const nx = ((seconds * (0.075 + i * 0.0015) + i * 0.137) % 1 + 1) % 1;
          const index = Math.min(samples, Math.round(nx * samples));
          const point = points[index];
          const radius = 1.2 + intensity * 1.15 + point.energy * 1.5;
          ctx.beginPath();
          ctx.fillStyle = "rgba(222, 218, 255, 0.88)";
          ctx.shadowColor = "#b6a5ff";
          ctx.shadowBlur = 12 + intensity * 8;
          ctx.globalAlpha = 0.32 + intensity * 0.36 + point.energy * 0.18;
          ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    const draw = (timestamp: number) => {
      animationFrame = 0;
      if (disposed || document.hidden) return;

      const frameInterval = voiceActiveRef.current ? 30 : 40;
      if (!reducedMotion && timestamp - lastFrameTime < frameInterval) {
        animationFrame = window.requestAnimationFrame(draw);
        return;
      }
      const delta = lastFrameTime ? Math.min(0.08, (timestamp - lastFrameTime) / 1000) : 1 / 30;
      lastFrameTime = timestamp;
      const seconds = timestamp / 1000;
      const targetIntensity = voiceActiveRef.current ? 1 : 0;
      const smoothing = targetIntensity > voiceIntensity ? 1 - Math.exp(-delta * 3.8) : 1 - Math.exp(-delta * 1.65);
      voiceIntensity += (targetIntensity - voiceIntensity) * smoothing;

      pulsesRef.current = pulsesRef.current.filter(
        (pulse) => timestamp - pulse.startedAt < pulse.duration,
      );

      ctx.clearRect(0, 0, width, height);
      drawBackgroundHaze(seconds, voiceIntensity);
      drawDust(seconds, voiceIntensity);
      const gradient = makeGradient(timestamp);
      drawRibbon(0, seconds, voiceIntensity, gradient, timestamp);
      drawRibbon(2, seconds, voiceIntensity, gradient, timestamp);
      drawRibbon(1, seconds, voiceIntensity, gradient, timestamp);

      if (!reducedMotion) animationFrame = window.requestAnimationFrame(draw);
    };

    const requestDraw = () => {
      if (disposed || document.hidden) return;
      if (reducedMotion) {
        if (animationFrame) window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        draw(performance.now());
      } else if (!animationFrame) {
        animationFrame = window.requestAnimationFrame(draw);
      }
    };

    const addPulse = (strength = 1) => {
      pulsesRef.current.push({
        startedAt: performance.now(),
        duration: 1320,
        strength,
      });
      if (pulsesRef.current.length > 3) pulsesRef.current.shift();
      requestDraw();
    };

    const playButtonThud = () => {
      const now = performance.now();
      if (now - lastButtonSoundRef.current < 55) return;
      lastButtonSoundRef.current = now;

      try {
        const AudioContextConstructor =
          window.AudioContext ||
          (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextConstructor) return;

        if (!audioContextRef.current || audioContextRef.current.state === "closed") {
          audioContextRef.current = new AudioContextConstructor();
        }
        const audioContext = audioContextRef.current;
        if (audioContext.state === "suspended") void audioContext.resume().catch(() => {});
        const hitTime = audioContext.currentTime + 0.012;
        createThud(audioContext, hitTime, 1);
        createThud(audioContext, hitTime + 0.145, 0.72);
      } catch {
        // Audio feedback must never block the actual button action.
      }
    };

    const handleDocumentClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const control = target.closest<HTMLElement>(
        'button, [role="button"], input[type="button"], input[type="submit"], input[type="reset"], a[download]',
      );
      if (!control || control.getAttribute("aria-disabled") === "true") return;
      if ("disabled" in control && Boolean((control as HTMLButtonElement).disabled)) return;

      addPulse(1.08);
      if (!isVoicePreviewControl(control)) playButtonThud();
    };

    const handleVoiceState = (event: Event) => {
      const active = (event as VoiceStateEvent).detail?.active ?? false;
      const wasActive = voiceActiveRef.current;
      voiceActiveRef.current = active;
      if (active && !wasActive) addPulse(0.82);
      else requestDraw();
    };

    const handleVoicePalette = (event: Event) => {
      const colors = (event as VoicePaletteEvent).detail?.colors;
      if (
        !Array.isArray(colors) ||
        colors.length !== 3 ||
        !colors.every((color) => typeof color === "string" && /^#[\da-f]{6}$/i.test(color))
      ) {
        return;
      }
      // Start the new palette at the left edge; its colour front travels with
      // the same click pulse that visibly bends the ribbons.
      paletteFromRef.current = paletteAt(1, performance.now());
      paletteRef.current = [colors[0], colors[1], colors[2]];
      paletteStartedAtRef.current = performance.now();
      requestDraw();
    };

    const handleMotionPreference = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      requestDraw();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (animationFrame) window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
      } else {
        lastFrameTime = 0;
        requestDraw();
      }
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("click", handleDocumentClick, true);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("vocal-oli:voice-state", handleVoiceState);
    window.addEventListener("vocal-oli:voice-palette", handleVoicePalette);
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    motionQuery.addEventListener?.("change", handleMotionPreference);

    return () => {
      disposed = true;
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("click", handleDocumentClick, true);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("vocal-oli:voice-state", handleVoiceState);
      window.removeEventListener("vocal-oli:voice-palette", handleVoicePalette);
      motionQuery.removeEventListener?.("change", handleMotionPreference);
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        void audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  const grainImage =
    "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.92' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.34'/%3E%3C/svg%3E\")";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="absolute inset-0 bg-[#05050c]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_54%,rgba(42,50,125,0.19),transparent_58%),radial-gradient(ellipse_at_78%_36%,rgba(91,45,137,0.12),transparent_47%),radial-gradient(ellipse_at_18%_67%,rgba(31,77,145,0.10),transparent_44%)]" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full opacity-100" />
      <div
        className="absolute inset-0 opacity-[0.045] mix-blend-soft-light"
        style={{ backgroundImage: grainImage, backgroundSize: "180px 180px" }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_24%,rgba(3,3,10,0.44)_100%)]" />
    </div>
  );
}
