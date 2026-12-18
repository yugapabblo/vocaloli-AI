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

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(132, now);
  oscillator.frequency.exponentialRampToValueAtTime(52, now + 0.13);

  lowPass.type = "lowpass";
  lowPass.frequency.setValueAtTime(260, now);
  lowPass.Q.value = 0.65;

  bodyGain.gain.setValueAtTime(0.0001, now);
  bodyGain.gain.exponentialRampToValueAtTime(0.19 * intensity, now + 0.008);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

  oscillator.connect(lowPass);
  lowPass.connect(bodyGain);
  bodyGain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.22);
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
    let bandHeight = clamp(Math.round(viewportHeight * 0.72), 380, 660);
    // A modest backing resolution keeps the full-screen effect inexpensive on high-DPI devices.
    let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.2);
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

      // Render at up to 30fps. The effect is dormant between interactions and playback.
      if (!reducedMotion && timestamp - lastFrameTime < 32) {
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

      if (auraRef.current) auraRef.current.style.opacity = voiceActive ? "1" : "0.78";

      const centerY = bandHeight * 0.5;
      const gap = width / barCount;
      const lineWidth = clamp(gap * 0.43, 5.2, 9.5);
      const gradient = coreContext.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, "#6388ff");
      gradient.addColorStop(0.28, "#818cf8");
      gradient.addColorStop(0.58, "#a78bfa");
      gradient.addColorStop(0.82, "#d18bf2");
      gradient.addColorStop(1, "#8b86ff");

      glowContext.clearRect(0, 0, width, bandHeight);
      coreContext.clearRect(0, 0, width, bandHeight);
      glowContext.beginPath();
      coreContext.beginPath();

      for (let i = 0; i < barCount; i++) {
        const x = (i + 0.5) * gap;
        const normalizedX = x / Math.max(1, width);
        const phase = now * 0.00325 + i * 0.31;
        const slowMotion = 0.5 + 0.5 * Math.sin(phase * 0.52 + i * 0.035);
        const fineMotion = Math.abs(Math.sin(phase * 1.35 + normalizedX * 8));

        let pulseEnergy = 0;
        for (const pulse of pulsesRef.current) {
          const progress = reducedMotion
            ? 0.5
            : clamp((now - pulse.startedAt) / pulse.duration, 0, 1);
          const front = -0.12 + progress * 1.25;
          const distance = normalizedX - front;
          const spread = 0.085;
          const primaryBeat = Math.exp(-(distance * distance) / (2 * spread * spread));
          const secondaryDistance = distance + 0.13;
          const secondaryBeat =
            0.58 * Math.exp(-(secondaryDistance * secondaryDistance) / (2 * spread * spread));
          const trailingRipple =
            distance < 0
              ? Math.exp(distance * 4.2) * 0.11 * Math.abs(Math.sin(phase * 1.2))
              : 0;
          pulseEnergy = Math.max(
            pulseEnergy,
            (primaryBeat + secondaryBeat + trailingRipple) * pulse.strength,
          );
        }

        // A pair of soft peaks travels across the bars like a heartbeat moving through sound.
        const beatPhase = ((now / 690 - normalizedX * 0.92) % 1 + 1) % 1;
        const lub = Math.exp(-((beatPhase - 0.13) ** 2) / (2 * 0.055 ** 2));
        const dub =
          0.62 * Math.exp(-((beatPhase - 0.29) ** 2) / (2 * 0.075 ** 2));
        const heartbeat = clamp(lub + dub, 0, 1.2);

        const voiceMotion = voiceActive
          ? 48 + heartbeat * 178 + slowMotion * 34 + fineMotion * 30
          : 0;
        const interactionMotion = pulseEnergy * (42 + 250 * (0.35 + fineMotion * 0.65));
        const heightValue = clamp(
          4 + voiceMotion + interactionMotion,
          3,
          bandHeight * 0.84,
        );
        const centerWobble = Math.sin(phase * 0.34) * (voiceActive ? 5.5 : 2.5);
        const top = centerY + centerWobble - heightValue / 2;
        const bottom = centerY + centerWobble + heightValue / 2;

        glowContext.moveTo(x, top);
        glowContext.lineTo(x, bottom);
        coreContext.moveTo(x, top);
        coreContext.lineTo(x, bottom);
      }

      // One wide, blurred pass creates the soft luminous projection without per-bar shadows.
      glowContext.strokeStyle = gradient;
      glowContext.lineCap = "round";
      glowContext.lineJoin = "round";
      glowContext.lineWidth = clamp(lineWidth * 5.2, 27, 48);
      glowContext.globalAlpha = voiceActive ? 0.58 : 0.46;
      glowContext.stroke();
      glowContext.globalAlpha = 1;

      // A restrained crisp core keeps the waveform legible through the glow.
      coreContext.strokeStyle = gradient;
      coreContext.lineCap = "round";
      coreContext.lineJoin = "round";
      coreContext.lineWidth = lineWidth;
      coreContext.globalAlpha = voiceActive ? 0.92 : 0.78;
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
      bandHeight = clamp(Math.round(viewportHeight * 0.72), 380, 660);
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.2);
      // Fewer, wider bars read as a soft vocal projection and cost less to render.
      barCount = clamp(Math.ceil(width / 25), 34, 76);
      resizeCanvas(glowCanvas, glowContext);
      resizeCanvas(coreCanvas, coreContext);
      requestDraw();
    };

    const addPulse = (strength = 1) => {
      // Respect reduced-motion preferences: keep the tactile click, skip the travelling animation.
      if (reducedMotion) return;
      pulsesRef.current.push({
        startedAt: performance.now(),
        duration: 980,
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
        // A paired, stronger low-frequency knock gives the click a heartbeat-like double impact.
        createThud(audioContext, hitTime, 1);
        createThud(audioContext, hitTime + 0.105, 0.78);
      } catch {
        // Audio feedback is an enhancement; it must never block a button action.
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

      addPulse(1);
      playButtonThud();
    };

    const handleVoiceState = (event: Event) => {
      const active = (event as VoiceStateEvent).detail?.active ?? false;
      const wasActive = voiceActiveRef.current;
      voiceActiveRef.current = active;
      if (active && !wasActive) {
        if (reducedMotion) requestDraw();
        else addPulse(0.9);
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
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_16%_18%,rgba(65,105,230,0.16),transparent_43%),radial-gradient(ellipse_at_82%_32%,rgba(139,92,246,0.18),transparent_48%),radial-gradient(ellipse_at_52%_100%,rgba(112,54,170,0.12),transparent_48%)]" />
      <div
        ref={auraRef}
        className="absolute left-[-18%] top-1/2 h-[min(72vh,660px)] min-h-[380px] w-[136%] -translate-y-1/2 rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(130,105,255,0.25)_0%,rgba(81,107,220,0.11)_38%,rgba(208,125,241,0.07)_58%,transparent_76%)] opacity-0 blur-[72px] transition-opacity duration-500"
      />
      <canvas
        ref={glowCanvasRef}
        className="absolute left-0 top-1/2 w-full -translate-y-1/2 opacity-85 blur-[27px]"
      />
      <canvas
        ref={coreCanvasRef}
        className="absolute left-0 top-1/2 w-full -translate-y-1/2 opacity-90 blur-[2px]"
      />
      <div
        className="absolute inset-0 opacity-[0.045] mix-blend-soft-light"
        style={{ backgroundImage: grainImage, backgroundSize: "180px 180px" }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(5,5,12,0.46)_100%)]" />
    </div>
  );
}
