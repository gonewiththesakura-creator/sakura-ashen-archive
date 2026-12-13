// Procedural Web Audio sound effects (zero external assets).

export function createAudioEngine() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          ctx = new AudioCtx();
        } catch {
          ctx = null;
        }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = 'triangle', gainVal = 0.08, slideTo = null) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  return {
    isMuted: () => muted,
    toggleMute: () => {
      muted = !muted;
      return muted;
    },
    playClick: () => tone(520, 0.05, 'sine', 0.05, 680),
    playCardDraw: () => tone(310, 0.08, 'triangle', 0.05, 490),
    playAttack: () => {
      tone(220, 0.14, 'sawtooth', 0.09, 75);
      tone(440, 0.08, 'triangle', 0.06, 160);
    },
    playBlock: () => {
      tone(580, 0.12, 'sine', 0.08, 720);
      tone(880, 0.1, 'triangle', 0.05, 880);
    },
    playBurn: () => {
      tone(180, 0.16, 'sawtooth', 0.06, 260);
      tone(340, 0.12, 'square', 0.03, 190);
    },
    playEnemyHit: () => tone(140, 0.18, 'sawtooth', 0.1, 65),
    playTurnChime: () => {
      tone(440, 0.12, 'triangle', 0.06, 440);
      setTimeout(() => tone(660, 0.16, 'triangle', 0.06, 660), 70);
    },
    playVictory: () => {
      [440, 554, 659, 880].forEach((f, idx) => {
        setTimeout(() => tone(f, 0.24, 'triangle', 0.08, f), idx * 90);
      });
    },
    playDefeat: () => {
      [330, 277, 220, 165].forEach((f, idx) => {
        setTimeout(() => tone(f, 0.28, 'sawtooth', 0.07, f * 0.9), idx * 120);
      });
    },
  };
}
