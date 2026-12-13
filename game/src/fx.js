// Ambient Canvas particle layer for rising vault embers and candlelight dust motes.

export function createVaultFx(canvas) {
  if (!canvas) return { destroy() {} };
  const ctx = canvas.getContext('2d');
  if (!ctx) return { destroy() {} };

  const embers = [];
  const count = 34;

  for (let i = 0; i < count; i++) {
    const seed = (i * 9301 + 49297) % 233280;
    const r1 = seed / 233280;
    const r2 = ((seed * 7 + 13) % 233280) / 233280;
    const r3 = ((seed * 19 + 71) % 233280) / 233280;
    embers.push({
      x: r1 * 1280,
      y: r2 * 400,
      vx: (r3 - 0.5) * 0.35,
      vy: -(0.35 + r1 * 0.65),
      size: 1.4 + r2 * 2.4,
      alpha: 0.35 + r3 * 0.55,
      warm: i % 4 !== 0,
    });
  }

  let rafId = 0;

  function drawFrame(advance = true) {
    if (!canvas.isConnected) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const p of embers) {
      if (advance) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -8) {
          p.y = canvas.height + 6;
          p.x = ((p.x + 173) % canvas.width);
        }
        if (p.x < 0) p.x += canvas.width;
        if (p.x > canvas.width) p.x -= canvas.width;
      }

      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 3.2);
      if (p.warm) {
        grad.addColorStop(0, `rgba(255, 198, 108, ${p.alpha})`);
        grad.addColorStop(0.5, `rgba(255, 102, 58, ${p.alpha * 0.55})`);
        grad.addColorStop(1, 'rgba(255, 80, 40, 0)');
      } else {
        grad.addColorStop(0, `rgba(140, 240, 255, ${p.alpha * 0.85})`);
        grad.addColorStop(1, 'rgba(56, 228, 255, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    rafId = requestAnimationFrame(() => drawFrame(true));
  }

  drawFrame(false);

  return {
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
    },
  };
}
