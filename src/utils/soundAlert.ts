let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

export function unlockNotificationAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function playSupportChime(volumePercent: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const playNotes = () => {
    const gainValue = Math.max(0.01, Math.min(0.45, (volumePercent / 100) * 0.35));
    const now = ctx.currentTime;

    const scheduleTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainValue, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    // Subtle two-note studio chime (C6 -> E6)
    scheduleTone(1046.5, 0, 0.16);
    scheduleTone(1318.5, 0.09, 0.24);
  };

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(playNotes)
      .catch(() => {});
  } else {
    playNotes();
  }
}
