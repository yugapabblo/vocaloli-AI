const activeVoiceSources = new Set<string>();

/** Tell the global vocal-chord backdrop whether any voice preview is playing. */
export function setVoicePlayback(source: string, isPlaying: boolean) {
  if (typeof window === "undefined") return;

  if (isPlaying) activeVoiceSources.add(source);
  else activeVoiceSources.delete(source);

  window.dispatchEvent(
    new CustomEvent("vocal-oli:voice-state", {
      detail: { active: activeVoiceSources.size > 0 },
    }),
  );
}


/** Keep the global background ribbons in sync with the selected showcase orb. */
export function setVoicePalette(colors: [string, string, string]) {
  if (typeof window === "undefined") return;

  window.dispatchEvent(
    new CustomEvent("vocal-oli:voice-palette", {
      detail: { colors },
    }),
  );
}
