"use client";

import { useEffect, useId, useRef } from "react";

const CAP = 8; // top of the capitals, in viewBox units
const BASE = 172; // baseline
const MIDDLE = (CAP + BASE) / 2;
const REVEAL = 130; // radius of the filled-in circle
const TAP_HOLD = 900; // ms the circle stays open after a tap, which has no hover
const TICKS = Array.from({ length: 21 }, (_, i) => i * 50);

const TYPE = {
  x: 500,
  y: BASE,
  textAnchor: "middle",
  textLength: 985,
  lengthAdjust: "spacingAndGlyphs",
  className: "font-display text-[226px] font-bold",
};

/**
 * The outlined name at the foot of the page, drawn on construction lines. Pointing at it
 * drops a plumb line and a signal square on the spot, and a circle of solid ink follows a
 * beat behind.
 */
export default function FooterWordmark() {
  const mask = useId();
  const svg = useRef(null);
  const reveal = useRef(null);
  const plumb = useRef(null);
  const square = useRef(null);
  const motion = useRef({ x: 500, y: MIDDLE, r: 0, toX: 500, toY: MIDDLE, toR: 0, frame: 0, last: 0, timer: 0 });

  useEffect(() => {
    const m = motion.current;
    return () => {
      cancelAnimationFrame(m.frame);
      clearTimeout(m.timer);
    };
  }, []);

  /** Ease the ink circle toward the pointer; keeps itself going until it has settled. */
  function step(now) {
    const m = motion.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dt = Math.min(0.05, (now - m.last) / 1000);
    m.last = now;
    const ease = (rate) => (still ? 1 : 1 - Math.exp(-dt * rate));
    m.x += (m.toX - m.x) * ease(11);
    m.y += (m.toY - m.y) * ease(11);
    m.r += (m.toR - m.r) * ease(9);

    const moving = Math.abs(m.toX - m.x) + Math.abs(m.toY - m.y) + Math.abs(m.toR - m.r) > 0.2;
    if (!moving) Object.assign(m, { x: m.toX, y: m.toY, r: m.toR });

    reveal.current?.setAttribute("cx", m.x);
    reveal.current?.setAttribute("cy", m.y);
    reveal.current?.setAttribute("r", m.r);
    m.frame = moving ? requestAnimationFrame(step) : 0;
  }

  function wake() {
    const m = motion.current;
    if (m.frame) return;
    m.last = performance.now();
    m.frame = requestAnimationFrame(step);
  }

  function follow(e) {
    const m = motion.current;
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return;
    clearTimeout(m.timer);
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    m.toX = Math.min(1000, Math.max(0, x));
    m.toY = Math.min(BASE + 12, Math.max(CAP - 12, y));
    // Open where the pointer came in, rather than sliding over from the last spot.
    if (m.r < 1) Object.assign(m, { x: m.toX, y: m.toY });
    m.toR = REVEAL;
    // The line and square stay exactly on the pointer.
    plumb.current?.setAttribute("transform", `translate(${m.toX} 0)`);
    plumb.current?.setAttribute("opacity", 1);
    square.current?.setAttribute("y", m.toY - 5.5);
    wake();
  }

  function close() {
    motion.current.toR = 0;
    plumb.current?.setAttribute("opacity", 0);
    wake();
  }

  function leave(e) {
    const m = motion.current;
    clearTimeout(m.timer);
    if (e.pointerType === "touch") m.timer = setTimeout(close, TAP_HOLD);
    else close();
  }

  return (
    <svg
      ref={svg}
      viewBox="0 -14 1000 208"
      onPointerDown={follow}
      onPointerMove={follow}
      onPointerLeave={leave}
      onPointerCancel={close}
      className="block w-full select-none px-8 py-8 sm:px-10"
      aria-hidden="true"
    >
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="-14" width="1000" height="208">
        <circle ref={reveal} cx="500" cy={MIDDLE} r="0" fill="white" />
      </mask>

      {/* construction lines: cap height, middle, baseline, and a ruler along the top */}
      <g stroke="var(--foreground)" strokeOpacity="0.28" strokeWidth="0.6">
        {[CAP, MIDDLE, BASE].map((y) => (
          <line key={y} x1="0" x2="1000" y1={y} y2={y} strokeDasharray="5 6" />
        ))}
        {TICKS.map((x) => (
          <line key={x} x1={x} x2={x} y1={CAP - 7} y2={CAP + 7} />
        ))}
      </g>

      <text {...TYPE} fill="none" stroke="var(--foreground)" strokeWidth="1">
        ONEFLOW
      </text>
      <text {...TYPE} fill="var(--foreground)" mask={`url(#${mask})`}>
        ONEFLOW
      </text>

      <g ref={plumb} opacity="0">
        <line y1="-14" y2="194" stroke="var(--brand)" strokeWidth="0.6" />
        <rect ref={square} x="-5.5" y={MIDDLE - 5.5} width="11" height="11" fill="var(--brand)" />
      </g>
    </svg>
  );
}
