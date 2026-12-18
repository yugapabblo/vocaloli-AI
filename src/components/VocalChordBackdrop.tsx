import { useEffect, useRef } from "react";

interface Pulse {
  startedAt: number;
  duration: number;
  strength: number;
}

interface VoiceStateEvent extends CustomEvent<{ active: boolean }> {}

function createThud(context: AudioContext) {
  const now = context.currentTime;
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
  bodyGain.gain.exponentialRampToValueAtTime(0.095, now + 0.008);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

  oscillator.connect(lowPass);
  lowPass.connect(bodyGain);
  bodyGain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.18);
}

export function VocalChordBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pulsesRef = useRef<Pulse[]>([]);
  const voiceActiveRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastButtonSoundRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !context) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.6);
    let animationFrame = 0;
    let previousFrame = 0;
    let reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let barCount = 0;
    let grainPattern: CanvasPattern | null = null;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.6);
      canvas.width = Math.max(1, Math.floor(width * pixelRatio));
      canvas.height = Math.max(1, Math.floor(height * pixelRatio));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      barCount = Math.max(72, Math.min(210, Math.ceil(width / 10.5)));

      const grainCanvas = document.createElement("canvas");
      grainCanvas.width = 128;
      grainCanvas.height = 128;
      const grainContext = grainCanvas.getContext("2d");
      if (grainContext) {
        const image = grainContext.createImageData(128, 128);
        for (let i = 0; i < image.data.length; i += 4) {
          const shade = 110 + Math.floor(Math.random() * 145);
          image.data[i] = shade;
          image.data[i + 1] = shade;
          image.data[i + 2] = shade;
          image.data[i + 3] = 70;
        }
        grainContext.putImageData(image, 0, 0);
        grainPattern = context.createPattern(grainCanvas, "repeat");
      }
    };

    const addPulse = (strength = 1) => {
      pulsesRef.current.push({
        startedAt: performance.now(),
        duration: reducedMotion ? 420 : 1450,
        strength,
      });
      if (pulsesRef.current.length > 7) pulsesRef.current.shift();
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
        createThud(audioContext);
      } catch {
        // Audio feedback is an enhancement; it must never block the button action.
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
      if (active && !wasActive) addPulse(0.9);
    };

    const handleMotionPreference = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
      } else if (!animationFrame) {
        previousFrame = 0;
        animationFrame = window.requestAnimationFrame(draw);
      }
    };

    const draw = (timestamp: number) => {
      if (document.hidden) {
        animationFrame = 0;
        return;
      }

      // Keep the effect light on high-refresh displays without making it feel choppy.
      const frameInterval = reducedMotion ? 100 : 28;
      if (timestamp - previousFrame < frameInterval) {
        animationFrame = window.requestAnimationFrame(draw);
        return;
      }
      previousFrame = timestamp;

      context.clearRect(0, 0, width, height);
      const now = timestamp;
      pulsesRef.current = pulsesRef.current.filter(
        (pulse) => now - pulse.startedAt < pulse.duration,
      );

      const gradient = context.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, "#60a5fa");
      gradient.addColorStop(0.34, "#818cf8");
      gradient.addColorStop(0.68, "#c084fc");
      gradient.addColorStop(1, "#e879f9");

      const centerY = height * 0.56;
      const gap = width / barCount;
      const lineWidth = Math.min(2.8, Math.max(1.35, gap * 0.27));
      const voiceActive = voiceActiveRef.current;
      const ambientPhase = now * 0.001;

      // A soft horizontal shadow gives the moving bars depth without obscuring content.
      if (voiceActive || pulsesRef.current.length > 0) {
        const glow = context.createLinearGradient(0, centerY - 150, 0, centerY + 150);
        glow.addColorStop(0, "rgba(129, 140, 248, 0)");
        glow.addColorStop(0.5, voiceActive ? "rgba(139, 92, 246, 0.075)" : "rgba(139, 92, 246, 0.045)");
        glow.addColorStop(1, "rgba(192, 132, 252, 0)");
        context.fillStyle = glow;
        context.fillRect(0, centerY - 150, width, 300);
      }

      context.save();
      context.globalCompositeOperation = "screen";
      context.lineCap = "round";
      context.lineWidth = lineWidth;
      context.strokeStyle = gradient;

      for (let i = 0; i < barCount; i++) {
        const x = (i + 0.5) * gap;
        const normalizedX = x / Math.max(1, width);
        const phase = ambientPhase * 2.1 + i * 0.47;
        const idle = 2.2 + (Math.sin(i * 0.18 + ambientPhase * 0.5) + 1) * 1.25;
        let pulseEnergy = 0;

        for (const pulse of pulsesRef.current) {
          const progress = Math.min(1, (now - pulse.startedAt) / pulse.duration);
          const front = -0.13 + progress * 1.28;
          const distance = normalizedX - front;
          const spread = reducedMotion ? 0.035 : 0.075;
          const packet = Math.exp(-(distance * distance) / (2 * spread * spread));
          const trailingRipple =
            distance < 0
              ? Math.exp(distance * 4.4) * 0.16 * Math.sin(phase * 1.8 + progress * 10)
              : 0;
          pulseEnergy = Math.max(pulseEnergy, packet * pulse.strength + trailingRipple * pulse.strength);
        }

        const voiceMotion = voiceActive
          ? reducedMotion
            ? 8
            : 22 + 34 * Math.abs(Math.sin(phase * 1.7)) + 24 * Math.abs(Math.sin(phase * 0.63 + i * 0.12))
          : 0;
        const pulseMotion = pulseEnergy * (18 + 104 * Math.abs(Math.sin(phase * 1.35)));
        const heightValue = Math.min(height * 0.22, idle + voiceMotion + pulseMotion);
        const opacity = Math.min(
          0.44,
          0.025 + (voiceActive ? 0.13 + (heightValue / 180) * 0.14 : 0) + pulseEnergy * 0.32,
        );
        const centerWobble = Math.sin(phase * 0.38) * (voiceActive ? 5 : 1.5);

        context.globalAlpha = opacity;
        context.shadowColor = "rgba(167, 139, 250, 0.75)";
        context.shadowBlur = voiceActive || pulseEnergy > 0.08 ? 12 : 3;
        context.beginPath();
        context.moveTo(x, centerY + centerWobble - heightValue / 2);
        context.lineTo(x, centerY + centerWobble + heightValue / 2);
        context.stroke();
      }
      context.restore();

      // Fine monochrome grain keeps the dark field tactile rather than flat.
      if (grainPattern) {
        context.save();
        context.globalAlpha = 0.055;
        context.globalCompositeOperation = "soft-light";
        context.fillStyle = grainPattern;
        context.fillRect(0, 0, width, height);
        context.restore();
      }

      animationFrame = window.requestAnimationFrame(draw);
    };

    resize();
    animationFrame = window.requestAnimationFrame(draw);
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("click", handleDocumentClick, true);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("vocal-oli:voice-state", handleVoiceState);

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    motionQuery.addEventListener?.("change", handleMotionPreference);

    return () => {
      window.cancelAnimationFrame(animationFrame);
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

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_14%_18%,rgba(59,130,246,0.11),transparent_38%),radial-gradient(ellipse_at_82%_30%,rgba(139,92,246,0.13),transparent_42%),radial-gradient(ellipse_at_55%_100%,rgba(88,28,135,0.09),transparent_45%)]" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full opacity-90" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#090910]/10 via-transparent to-[#08080e]/35" />
    </div>
  );
}
