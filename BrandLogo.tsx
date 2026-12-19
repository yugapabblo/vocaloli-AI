export function BrandLogo({ className = "size-10" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://w3.org"
      className={className}
    >
      <defs>
        <linearGradient id="oli-bg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e1b4b" />
          <stop offset="50%" stopColor="#09090b" />
          <stop offset="100%" stopColor="#172554" />
        </linearGradient>
        <linearGradient id="oli-ring" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#a855f7" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#f472b6" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id="oli-wave" x1="12" y1="12" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#e879f9" />
        </linearGradient>
        <radialGradient id="oli-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#818cf8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#818cf8" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#oli-bg)" />
      <rect x="2" y="2" width="44" height="44" rx="13" stroke="url(#oli-ring)" strokeWidth="1.5" />
      <circle cx="24" cy="24" r="16" fill="url(#oli-glow)" />

      {/* Outer acoustic arcs */}
      <path
        d="M11 19C9.8 22 9.8 26 11 29"
        stroke="url(#oli-wave)"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M37 19C38.2 22 38.2 26 37 29"
        stroke="url(#oli-wave)"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.65"
      />

      {/* Precision harmonic equalizer bars */}
      <rect x="15.5" y="19" width="2.6" height="10" rx="1.3" fill="url(#oli-wave)" />
      <rect x="20" y="13" width="2.6" height="22" rx="1.3" fill="#ffffff" />
      <rect x="24.5" y="16" width="2.6" height="16" rx="1.3" fill="url(#oli-wave)" />
      <rect x="29" y="20.5" width="2.6" height="7" rx="1.3" fill="url(#oli-wave)" />
    </svg>
  );
}
