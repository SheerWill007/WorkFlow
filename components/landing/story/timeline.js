/**
 * The truck story's timeline: everything that moves is a pure function of the
 * scroll progress p (0 at the top of the story, 1 at the end). No React, no three.js,
 * so it can be unit-tested and shared by the 3D scene and the HTML overlays.
 *
 *   0.00–0.08  hero: the yard at dusk, a container hanging under the crane
 *   0.08–0.22  01 Plan: the crane lowers the container onto the trailer
 *   0.22–0.38  02 Execute: the truck pulls away, speed climbs
 *   0.38–0.72  milestones: overhead view, gates New → In progress → Blocked → Done
 *   0.72–0.88  03 Bill: into the depot, invoice sent, revenue/cost/profit count up
 *   0.88–1.00  outro: pull back to an aerial view of the whole route
 */

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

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

/** Where along the road (0 = yard, 1 = depot) the truck is, by scroll progress. */
export const truckAlongRoad = monotoneCubic([
  [0, 0],
  [0.22, 0],
  [0.32, 0.13],
  [0.46, 0.4],
  [0.54, 0.52],
  [0.6, 0.547], // braking for the Blocked barrier
  [0.63, 0.552], // waiting while it lifts
  [0.7, 0.66],
  [0.8, 0.9],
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

/** Crane and container during loading. */
export const CRANE = { hangY: 9.8, bedY: 2.95, topY: 11.2 };
export function craneState(p) {
  const lower = easeInOut(clamp01((p - 0.09) / 0.08)); // 0.09 → 0.17
  const raise = easeInOut(clamp01((p - 0.185) / 0.04)); // 0.185 → 0.225
  const containerOnTruck = p >= 0.172;
  const spreaderY = containerOnTruck ? lerp(CRANE.bedY + 1.35, CRANE.topY, raise) : lerp(CRANE.hangY + 1.35, CRANE.bedY + 1.35, lower);
  return {
    containerOnTruck,
    containerY: containerOnTruck ? CRANE.bedY : lerp(CRANE.hangY, CRANE.bedY, lower),
    spreaderY,
  };
}

/** The depot's "invoice sent" moment. */
export const invoiceSent = (p) => p >= 0.84;

/**
 * Camera shots, as keyframes. The scene turns each shot name into a position and
 * look-at point (some follow the truck); between two keyframes it blends with
 * smoothstep.
 */
export const CAMERA_KEYS = [
  [0, "establish"],
  [0.06, "establish"],
  [0.12, "loading"],
  [0.215, "loading"],
  [0.28, "side"],
  [0.36, "side"],
  [0.45, "top"],
  [0.77, "top"],
  [0.84, "arrive"],
  [0.9, "arrive"],
  [0.975, "aerial"],
  [1, "aerial"],
];

export function cameraBlend(p) {
  for (let i = 0; i < CAMERA_KEYS.length - 1; i++) {
    const [p0, a] = CAMERA_KEYS[i];
    const [p1, b] = CAMERA_KEYS[i + 1];
    if (p <= p1) return { from: a, to: b, t: a === b ? 0 : smoothstep(p0, p1, p) };
  }
  const last = CAMERA_KEYS[CAMERA_KEYS.length - 1][1];
  return { from: last, to: last, t: 0 };
}

/**
 * How far to push the subject away from the chapter text (0–1). Wide screens put the
 * text on the left for chapters 01–03 only; narrow screens put every card at the
 * bottom, the closing one included.
 */
export function framingShift(p, narrow = false) {
  const on = smoothstep(0.065, 0.1, p);
  const off = narrow ? 0 : smoothstep(0.885, 0.93, p);
  return on * (1 - off);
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

/** Which chapter the rail highlights: 0 Plan, 1 Execute, 2 Bill. */
export const chapterIndex = (p) => (p < 0.23 ? 0 : p < 0.725 ? 1 : 2);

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
