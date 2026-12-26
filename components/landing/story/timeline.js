/**
 * The truck story's timeline: everything that moves is a function of the scroll
 * progress p (0 at the top of the story, 1 at the end). No React, no three.js, so it
 * can be unit-tested and shared by the 3D scene and the HTML overlays. The scene adds
 * weight on top (springs for the suspension and the camera), but never decides where
 * the truck is.
 *
 *   0.00–0.07  hero: the drawing of the yard, a container hanging over the trailer
 *   0.07–0.22  01 Plan: the truck comes apart, goes back together, takes its load
 *   0.22–0.38  02 Execute: it pulls away, leaving the route drawn behind it
 *   0.38–0.72  milestones: from gate to gate, New → In progress → Blocked → Done
 *   0.72–0.88  03 Bill: the sheet makes a quarter turn, into the depot, invoice sent
 *   0.88–1.00  outro: the drawing tips up into a flat plan of the whole route
 */

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Monotone cubic interpolation (Fritsch–Carlson) through [x, y] points:
 * smooth speed between keyframes, and it never overshoots (the truck never reverses).
 */
export function monotoneCubic(points) {
  const n = points.length;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const d = []; // secant slopes
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}

/**
 * Where along the road (0 = yard, 1 = depot) the truck is, by scroll progress. It runs
 * from gate to gate, easing off before each one and pulling away after it.
 */
export const truckAlongRoad = monotoneCubic([
  [0, 0],
  [0.22, 0],
  [0.3, 0.1],
  [0.38, 0.245],
  [0.42, 0.285], // eases past New
  [0.47, 0.36],
  [0.5, 0.41], // In progress
  [0.54, 0.5],
  [0.575, 0.535], // braking for the Blocked barrier
  [0.6, 0.545],
  [0.63, 0.551], // waiting while it lifts
  [0.68, 0.66],
  [0.72, 0.735], // Done
  [0.78, 0.86],
  [0.84, 0.96],
  [0.88, 1],
  [1, 1],
]);

const KMH_PER_UNIT = 40; // road units per unit of progress → km/h on the readout

/** Speed readout in km/h (0 when parked). */
export function speedKmh(p) {
  const e = 0.002;
  const du = (truckAlongRoad(Math.min(1, p + e)) - truckAlongRoad(Math.max(0, p - e))) / (2 * e);
  const kmh = du * KMH_PER_UNIT;
  return kmh < 1 ? 0 : Math.round(kmh);
}

/** Milestone gates along the road, by road position. */
export const GATES = [
  { id: "new", label: "NEW", u: 0.3 },
  { id: "progress", label: "IN PROGRESS", u: 0.43 },
  { id: "blocked", label: "BLOCKED", u: 0.56, barrier: true },
  { id: "done", label: "DONE", u: 0.74 },
];

/** How far the Blocked barrier has lifted, 0–1. */
export const barrierLift = (p) => smoothstep(0.598, 0.628, p);

/**
 * The exploded view: how far each part of the truck has drifted from its place, 0–1.
 * All parts leave together, then return one after another in this order.
 */
export const PARTS = ["wheels", "chassis", "trailer", "cab"];
export function partSpread(p, part) {
  const i = PARTS.indexOf(part);
  const out = easeInOut(clamp01((p - 0.065) / 0.04));
  const back = easeInOut(clamp01((p - 0.125 - i * 0.007) / 0.03));
  return out * (1 - back);
}

/** Crane and container during loading (heights in metres; container heights are its centre). */
export const CRANE = { hangY: 6.5, bedY: 2.9, topY: 9.2, spreaderGap: 1.42 };
export const LOADED_AT = 0.19;
export function craneState(p) {
  const lower = easeInOut(clamp01((p - 0.15) / (LOADED_AT - 0.15)));
  const raise = easeInOut(clamp01((p - 0.196) / 0.03));
  const containerOnTruck = p >= LOADED_AT;
  const containerY = lerp(CRANE.hangY, CRANE.bedY, lower);
  return {
    containerOnTruck,
    containerY,
    spreaderY: lerp(containerY + CRANE.spreaderGap, CRANE.topY, containerOnTruck ? raise : 0),
  };
}

/** The depot's "invoice sent" moment. */
export const invoiceSent = (p) => p >= 0.84;

/**
 * Camera shots, as keyframes. The camera is orthographic: it never flies, it moves
 * over the sheet, zooms, and turns the sheet by a quarter. The scene turns each shot
 * name into an angle, a point to look at and an area to fit (some follow the truck).
 */
export const CAMERA_KEYS = [
  [0, "yard"],
  [0.06, "yard"],
  [0.105, "parts"],
  [0.2, "parts"],
  [0.27, "ride"],
  [0.37, "ride"],
  [0.44, "gates"],
  [0.7, "gates"],
  [0.785, "dock"],
  [0.89, "dock"],
  [0.965, "map"],
  [1, "map"],
];

export function cameraBlend(p) {
  for (let i = 0; i < CAMERA_KEYS.length - 1; i++) {
    const [p0, a] = CAMERA_KEYS[i];
    const [p1, b] = CAMERA_KEYS[i + 1];
    if (p <= p1) return { from: a, to: b, t: a === b ? 0 : easeInOut(clamp01((p - p0) / (p1 - p0))) };
  }
  const last = CAMERA_KEYS[CAMERA_KEYS.length - 1][1];
  return { from: last, to: last, t: 0 };
}

/** Text overlays: which one shows, by progress range (with 2% fades). */
export const OVERLAYS = [
  { id: "hero", from: -1, to: 0.07 },
  { id: "plan", from: 0.085, to: 0.22 },
  { id: "execute", from: 0.24, to: 0.38 },
  { id: "milestones", from: 0.41, to: 0.7 },
  { id: "bill", from: 0.735, to: 0.885 },
  { id: "outro", from: 0.91, to: 2 },
];

export function overlayOpacity(p, id) {
  const o = OVERLAYS.find((x) => x.id === id);
  if (!o) return 0;
  return smoothstep(o.from, o.from + 0.02, p) * (1 - smoothstep(o.to - 0.02, o.to, p));
}

/**
 * Which overlay's layout the drawing should make room for. Each overlay leaves a
 * different part of the screen free; between two of them the scene glides across.
 */
export function overlayBlend(p) {
  for (let i = 0; i < OVERLAYS.length - 1; i++) {
    const a = OVERLAYS[i];
    const b = OVERLAYS[i + 1];
    const start = a.to - 0.02;
    const end = b.from + 0.02;
    if (p <= start) return { from: a.id, to: a.id, t: 0 };
    if (p < end) return { from: a.id, to: b.id, t: smoothstep(start, end, p) };
  }
  const last = OVERLAYS[OVERLAYS.length - 1].id;
  return { from: last, to: last, t: 0 };
}

/** The three chapters on the progress strip: 0 Plan, 1 Execute, 2 Bill. */
export const CHAPTER_STARTS = [0.06, 0.23, 0.725, 0.9];
export const chapterIndex = (p) => (p < CHAPTER_STARTS[1] ? 0 : p < CHAPTER_STARTS[2] ? 1 : 2);
/** How far through chapter i the story is, 0–1. */
export const chapterProgress = (p, i) =>
  clamp01((p - CHAPTER_STARTS[i]) / (CHAPTER_STARTS[i + 1] - CHAPTER_STARTS[i]));

/** The numbers on the heads-up display. Sample data for the story, not real figures. */
export function counters(p) {
  const money = easeInOut(clamp01((p - 0.77) / 0.09));
  return {
    tasksDone: Math.round(lerp(3, 10, smoothstep(0.3, 0.74, p))),
    tasksTotal: 10,
    hours: Math.round(lerp(0, 312, smoothstep(0.24, 0.8, p))),
    revenue: Math.round(620000 * money),
    cost: Math.round(385000 * money),
    profit: Math.round(235000 * money),
  };
}

/** For "reduce motion": jump between a few still frames instead of moving continuously. */
export function stillFrame(p) {
  if (p < 0.08) return 0.02;
  if (p < 0.235) return 0.2;
  if (p < 0.4) return 0.33;
  if (p < 0.72) return 0.66;
  if (p < 0.9) return 0.86;
  return 0.98;
}
