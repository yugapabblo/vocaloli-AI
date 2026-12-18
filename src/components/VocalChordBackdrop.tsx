import { useEffect, useRef } from "react";

interface Pulse {
  startedAt: number;
  duration: number;
  strength: number;
}

type VoiceStateEvent = CustomEvent<{ active: boolean }>;

function createThud(context: AudioContext, startAt: number, intensity = 1) {
  const now = startAt;
  const oscillator = context.createOscillator();
  const bodyGain = context.createGain();
  const lowPass = context.createBiquadFilter();
  const textureOscillator = context.createOscillator();
  const textureGain = context.createGain();
  const textureFilter = context.createBiquadFilter();

  // A slower, rounded low-frequency body avoids the sharp click of a fast transient.
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(96, now);
  oscillator.frequency.exponentialRampToValueAtTime(48, now + 0.29);

  lowPass.type = "lowpass";
  lowPass.frequency.setValueAtTime(178, now);
  lowPass.Q.value = 0.58;

  // A quiet upper body adds the soft wooden depth of a physical thump without a click.
  textureOscillator.type = "sine";
  textureOscillator.frequency.setValueAtTime(142, now);
  textureOscillator.frequency.exponentialRampToValueAtTime(88, now + 0.18);
  textureFilter.type = "lowpass";
  textureFilter.frequency.setValueAtTime(230, now);
  textureFilter.Q.value = 0.5;

  // The combined layers stay rounded, moderately present, and free of a sharp attack.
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
  // Explicit opt-out markers and recognisable voice-preview card wrappers.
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

  // Check only nearby, reasonably-sized containers so a page-wide "Voice" heading
  // does not accidentally silence every button in the Studio.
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
  const glowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const coreCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
  const pulsesRef = useRef<Pulse[]>([]);
  const voiceActiveRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastButtonSoundRef = useRef(0);

  useEffect(() => {
    const glowCanvas = glowCanvasRef.current;
    const coreCanvas = coreCanvasRef.current;
    const glowContext = glowCanvas?.getContext("2d", { alpha: true });
    const coreContext = coreCanvas?.getContext("2d", { alpha: true });

    if (!glowCanvas || !coreCanvas || !glowContext || !coreContext) return;

    let width = Math.max(1, window.innerWidth);
    let viewportHeight = Math.max(1, window.innerHeight);
    let bandHeight = clamp(Math.round(viewportHeight * 0.86), 480, 820);
    let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.15);
    let barCount = 0;
    let animationFrame = 0;
    let lastFrameTime = 0;
    let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let disposed = false;

    const resizeCanvas = (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => {
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(bandHeight * pixelRatio));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${bandHeight}px`;
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };

    const clearCanvases = () => {
      glowContext.clearRect(0, 0, width, bandHeight);
      coreContext.clearRect(0, 0, width, bandHeight);
      if (auraRef.current) auraRef.current.style.opacity = "0";
    };

    const draw = (timestamp: number) => {
      animationFrame = 0;
      if (disposed || document.hidden) return;

      // Keep the effect fluid while avoiding unnecessary work on inactive screens.
      if (!reducedMotion && timestamp - lastFrameTime < 16) {
        animationFrame = window.requestAnimationFrame(draw);
        return;
      }
      lastFrameTime = timestamp;

      const now = timestamp || performance.now();
      pulsesRef.current = pulsesRef.current.filter(
        (pulse) => now - pulse.startedAt < pulse.duration,
      );
      const voiceActive = voiceActiveRef.current;
      const isActive = voiceActive || pulsesRef.current.length > 0;

      if (!isActive) {
        clearCanvases();
        return;
      }

      if (auraRef.current) auraRef.current.style.opacity = voiceActive ? "1" : "0.9";

      const centerY = bandHeight * 0.5;
      const gap = width / barCount;
      const chordWidth = clamp(gap * 0.76, 15, 23);
      const gradient = coreContext.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, "#648cff");
      gradient.addColorStop(0.22, "#788cff");
      gradient.addColorStop(0.48, "#a18bff");
      gradient.addColorStop(0.72, "#d28bff");
      gradient.addColorStop(0.9, "#a78bfa");
      gradient.addColorStop(1, "#718cff");

      glowContext.clearRect(0, 0, width, bandHeight);
      coreContext.clearRect(0, 0, width, bandHeight);

      glowContext.beginPath();
      coreContext.beginPath();

      for (let i = 0; i < barCount; i++) {
        const x = (i + 0.5) * gap;
        const normalizedX = x / Math.max(1, width);
        const phase = now * 0.0082 + i * 0.43;
        const slowMotion = 0.5 + 0.5 * Math.sin(phase * 0.72 + i * 0.075);
        const fineMotion = Math.abs(Math.sin(phase * 1.65 + normalizedX * 10));
        const microMotion = Math.abs(Math.sin(phase * 2.35 - i * 0.11));

        let pulseEnergy = 0;
        for (const pulse of pulsesRef.current) {
          const progress = reducedMotion
            ? 0.5
            : clamp((now - pulse.startedAt) / pulse.duration, 0, 1);
          const front = -0.16 + progress * 1.32;
          const distance = normalizedX - front;
          const spread = 0.105;
          const mainWave = Math.exp(-(distance * distance) / (2 * spread * spread));
          const echoDistance = distance + 0.17;
          const echoWave =
            0.72 * Math.exp(-(echoDistance * echoDistance) / (2 * (spread * 0.82) ** 2));
          const wake = distance < 0
            ? Math.exp(distance * 3.6) * 0.18 * Math.abs(Math.sin(phase * 1.4))
            : 0;
          pulseEnergy = Math.max(
            pulseEnergy,
            (mainWave + echoWave + wake) * pulse.strength,
          );
        }

        // A quick paired contraction travels through the full chord field.
        const beatPhase = ((now / 470 - normalizedX * 1.08) % 1 + 1) % 1;
        const firstBeat = Math.exp(-((beatPhase - 0.12) ** 2) / (2 * 0.052 ** 2));
        const secondBeat =
          0.78 * Math.exp(-((beatPhase - 0.285) ** 2) / (2 * 0.068 ** 2));
        const heartbeat = clamp(firstBeat + secondBeat, 0, 1.35);

        const voiceMotion = voiceActive
          ? 92 + heartbeat * 285 + slowMotion * 66 + fineMotion * 52 + microMotion * 28
          : 0;
        const interactionMotion = pulseEnergy * (100 + 340 * (0.35 + fineMotion * 0.65));
        const heightValue = clamp(
          8 + voiceMotion + interactionMotion,
          5,
          bandHeight * 0.94,
        );
        const centerWobble =
          Math.sin(phase * 0.58 + i * 0.08) * (voiceActive ? 12 : 5);
        const top = centerY + centerWobble - heightValue / 2;
        const bottom = centerY + centerWobble + heightValue / 2;

        glowContext.moveTo(x, top);
        glowContext.lineTo(x, bottom);
        coreContext.moveTo(x, top);
        coreContext.lineTo(x, bottom);
      }

      // Three glow layers: a broad atmospheric bloom, a dense luminous body, and a bright core.
      glowContext.strokeStyle = gradient;
      glowContext.lineCap = "round";
      glowContext.lineJoin = "round";
      glowContext.lineWidth = clamp(chordWidth * 6.2, 96, 142);
      glowContext.globalAlpha = voiceActive ? 0.24 : 0.20;
      glowContext.stroke();

      glowContext.lineWidth = clamp(chordWidth * 3.65, 58, 84);
      glowContext.globalAlpha = voiceActive ? 0.42 : 0.34;
      glowContext.stroke();

      glowContext.lineWidth = clamp(chordWidth * 1.9, 30, 44);
      glowContext.globalAlpha = voiceActive ? 0.68 : 0.54;
      glowContext.stroke();
      glowContext.globalAlpha = 1;

      // Broad, softly blurred chord bodies rather than thin equalizer strokes.
      coreContext.strokeStyle = gradient;
      coreContext.lineCap = "round";
      coreContext.lineJoin = "round";
      coreContext.lineWidth = chordWidth;
      coreContext.globalAlpha = voiceActive ? 0.86 : 0.72;
      coreContext.stroke();

      // Fine luminous centre gives each thick chord a polished, glass-like highlight.
      coreContext.lineWidth = clamp(chordWidth * 0.28, 3.5, 6);
      coreContext.globalAlpha = voiceActive ? 0.78 : 0.62;
      coreContext.stroke();
      coreContext.globalAlpha = 1;

      if (!reducedMotion && (voiceActiveRef.current || pulsesRef.current.length > 0)) {
        animationFrame = window.requestAnimationFrame(draw);
      }
    };

    const requestDraw = () => {
      if (disposed || document.hidden) return;
      if (reducedMotion) {
        if (animationFrame) window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        draw(performance.now());
        return;
      }
      if (!animationFrame) animationFrame = window.requestAnimationFrame(draw);
    };

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      viewportHeight = Math.max(1, window.innerHeight);
      bandHeight = clamp(Math.round(viewportHeight * 0.86), 480, 820);
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.15);
      // Fewer, substantially wider columns create the impression of thick vocal structures.
      barCount = clamp(Math.ceil(width / 34), 30, 64);
      resizeCanvas(glowCanvas, glowContext);
      resizeCanvas(coreCanvas, coreContext);
      requestDraw();
    };

    const addPulse = (strength = 1) => {
      if (reducedMotion) return;
      pulsesRef.current.push({
        startedAt: performance.now(),
        duration: 820,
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
          (window as typeof window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioContextConstructor) return;

        if (!audioContextRef.current || audioContextRef.current.state === "closed") {
          audioContextRef.current = new AudioContextConstructor();
        }

        const audioContext = audioContextRef.current;
        if (audioContext.state === "suspended") {
          void audioContext.resume().catch(() => {});
        }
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

      // Keep the visual pulse for every interaction, but keep voice auditions silent.
      addPulse(1.18);
      if (!isVoicePreviewControl(control)) playButtonThud();
    };

    const handleVoiceState = (event: Event) => {
      const active = (event as VoiceStateEvent).detail?.active ?? false;
      const wasActive = voiceActiveRef.current;
      voiceActiveRef.current = active;
      if (active && !wasActive) {
        if (reducedMotion) requestDraw();
        else addPulse(1.08);
      } else {
        requestDraw();
      }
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

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    motionQuery.addEventListener?.("change", handleMotionPreference);

    return () => {
      disposed = true;
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("click", handleDocumentClick, true);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("vocal-oli:voice-state", handleVoiceState);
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
      <div className="absolute inset-0 bg-[#080810]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_16%_18%,rgba(65,105,230,0.19),transparent_43%),radial-gradient(ellipse_at_82%_32%,rgba(139,92,246,0.23),transparent_48%),radial-gradient(ellipse_at_52%_100%,rgba(112,54,170,0.16),transparent_48%)]" />
      <div
        ref={auraRef}
        className="absolute left-[-22%] top-1/2 h-[min(86vh,820px)] min-h-[480px] w-[144%] -translate-y-1/2 rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(142,116,255,0.34)_0%,rgba(92,112,238,0.17)_36%,rgba(208,125,241,0.12)_58%,transparent_76%)] opacity-0 blur-[92px] transition-opacity duration-300"
      />
      <canvas
        ref={glowCanvasRef}
        className="absolute left-0 top-1/2 w-full -translate-y-1/2 opacity-100 blur-[34px]"
      />
      <canvas
        ref={coreCanvasRef}
        className="absolute left-0 top-1/2 w-full -translate-y-1/2 opacity-95 blur-[3px]"
      />
      <div
        className="absolute inset-0 opacity-[0.045] mix-blend-soft-light"
        style={{ backgroundImage: grainImage, backgroundSize: "180px 180px" }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(5,5,12,0.42)_100%)]" />
    </div>
  );
}
