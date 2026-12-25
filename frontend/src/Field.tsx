import { useEffect, useRef } from "react";
import { useMotion } from "./Experience";

// Render a sparse lattice on a separate layer so canvas text stays sharp and
// the WebGL surface can be dragged independently.
export function Field({ paused }: { paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { ascii, color, power } = useMotion();
  useEffect(() => {
    const node = canvas.current;
    const hero = node?.closest(".hero");
    const ctx = node?.getContext("2d");
    if (!node || !hero || !ctx || !ascii) return;
    let frame = 0,
      w = 0,
      h = 0,
      visible = true,
      t = 0,
      last = 0;
    let px = -999,
      py = -999;
    const glyphs = "01/:.+-=<>*";
    const points = Array.from({ length: 440 }, (_, i) => ({
      x: (i * 0.618033989) % 1,
      y: (i * 0.41421356) % 1,
      seed: (i * 0.7319) % 1,
    }));
    function draw(now: number) {
      if (!node || !ctx || !visible || document.hidden) return;
      if (power && !paused) frame = requestAnimationFrame(draw);
      if (now - last < 50 && power && !paused) return;
      if (!paused) t += Math.min(now - last, 80) * power * 0.001;
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.font = "10px monospace";
      ctx.fillStyle = color;
      const count = Math.min(points.length, Math.round((w * h) / 1500));
      for (let i = 0; i < count; i++) {
        const p = points[i];
        let x = p.x * w,
          y = p.y * h + 12 * Math.sin(t * 0.45 + p.seed * 25);
        const dx = x - px,
          dy = y - py,
          dist = Math.hypot(dx, dy);
        const focus = Math.max(0, 1 - dist / 125);
        x += dx * focus * power;
        y += dy * focus * power;
        ctx.globalAlpha = 0.055 + 0.22 * p.seed * p.seed + focus * 0.6;
        const index = (i + Math.floor(t * 0.45 + p.seed * 10)) % glyphs.length;
        ctx.fillText(glyphs[index], x, y);
      }
    }
    const redraw = () => {
      cancelAnimationFrame(frame);
      last = 0;
      frame = requestAnimationFrame(draw);
    };
    const resize = new ResizeObserver(() => {
      const d = Math.min(devicePixelRatio, 2);
      w = node.clientWidth;
      h = node.clientHeight;
      node.width = w * d;
      node.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      redraw();
    });
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      redraw();
    });
    function move(e: Event) {
      const event = e as PointerEvent;
      const rect = node!.getBoundingClientRect();
      px = event.clientX - rect.left;
      py = event.clientY - rect.top;
    }
    function leave() {
      px = py = -999;
    }
    resize.observe(node);
    observer.observe(node);
    if (!paused && power) {
      hero.addEventListener("pointermove", move);
      hero.addEventListener("pointerleave", leave);
    }
    document.addEventListener("visibilitychange", redraw);
    return () => {
      resize.disconnect();
      observer.disconnect();
      cancelAnimationFrame(frame);
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", redraw);
    };
  }, [power, color, paused, ascii]);
  return ascii ? (
    <canvas className="ascii-field" ref={canvas} aria-hidden="true" />
  ) : null;
}
