import { describe, expect, it } from "vitest";
import {
  CAMERA_KEYS,
  CRANE,
  GATES,
  LOADED_AT,
  OVERLAYS,
  PARTS,
  barrierLift,
  cameraBlend,
  chapterIndex,
  chapterProgress,
  counters,
  craneState,
  overlayBlend,
  overlayOpacity,
  partSpread,
  speedKmh,
  stillFrame,
  truckAlongRoad,
} from "@/components/landing/story/timeline";

const samples = Array.from({ length: 2001 }, (_, i) => i / 2000);

describe("truck movement", () => {
  it("starts parked, ends at the depot and never reverses", () => {
    expect(truckAlongRoad(0)).toBe(0);
    expect(truckAlongRoad(1)).toBe(1);
    let last = -Infinity;
    for (const p of samples) {
      const u = truckAlongRoad(p);
      expect(u).toBeGreaterThanOrEqual(last - 1e-9);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(1);
      last = u;
    }
  });

  it("stays parked under the crane until the container is on", () => {
    for (const p of samples.filter((p) => p <= 0.22)) expect(truckAlongRoad(p)).toBe(0);
    expect(craneState(0.21).containerOnTruck).toBe(true);
    expect(craneState(0.05).containerOnTruck).toBe(false);
  });

  it("is whole at the start, comes apart, and is back together before the load lands", () => {
    for (const part of PARTS) {
      expect(partSpread(0, part)).toBe(0);
      expect(partSpread(0.115, part)).toBe(1);
      for (const p of samples.filter((p) => p >= LOADED_AT)) expect(partSpread(p, part), `${part} p=${p}`).toBe(0);
    }
  });

  it("lowers the container onto the trailer without a jump", () => {
    expect(craneState(0).containerY).toBe(CRANE.hangY);
    expect(craneState(LOADED_AT).containerY).toBeCloseTo(CRANE.bedY, 5);
    let last = craneState(0);
    for (const p of samples) {
      const now = craneState(p);
      expect(Math.abs(now.containerY - last.containerY), `p=${p}`).toBeLessThan(0.2);
      expect(Math.abs(now.spreaderY - last.spreaderY), `p=${p}`).toBeLessThan(0.3);
      last = now;
    }
  });

  it("reads 0 km/h parked and at the end, and stays at a believable speed", () => {
    expect(speedKmh(0.1)).toBe(0);
    expect(speedKmh(0.95)).toBe(0);
    const top = Math.max(...samples.map(speedKmh));
    expect(top).toBeGreaterThan(60);
    expect(top).toBeLessThan(130);
  });

  it("waits at the Blocked gate until the barrier is up", () => {
    const blocked = GATES.find((g) => g.barrier);
    for (const p of samples) {
      if (barrierLift(p) < 1) expect(truckAlongRoad(p), `p=${p}`).toBeLessThan(blocked.u);
    }
  });
});

describe("chapters and text", () => {
  it("never shows two chapters at once", () => {
    for (const p of samples) {
      const visible = OVERLAYS.filter(({ id }) => overlayOpacity(p, id) > 0.5);
      expect(visible.length, `p=${p}`).toBeLessThanOrEqual(1);
    }
  });

  it("opens on the hero and ends on the call to action", () => {
    expect(overlayOpacity(0, "hero")).toBe(1);
    expect(overlayOpacity(1, "outro")).toBe(1);
  });

  it("walks the chapter rail forward only", () => {
    let last = 0;
    for (const p of samples) {
      const c = chapterIndex(p);
      expect(c).toBeGreaterThanOrEqual(last);
      last = c;
    }
    expect(last).toBe(2);
  });

  it("fills the chapter strip in order", () => {
    for (const p of samples) {
      const [plan, execute, bill] = [0, 1, 2].map((i) => chapterProgress(p, i));
      if (execute > 0) expect(plan).toBe(1);
      if (bill > 0) expect(execute).toBe(1);
    }
    expect(chapterProgress(1, 2)).toBe(1);
  });

  it("shows a fully visible chapter on every reduced-motion still frame", () => {
    for (const p of samples) {
      const frame = stillFrame(p);
      const shown = OVERLAYS.some(({ id }) => overlayOpacity(frame, id) === 1);
      expect(shown, `p=${p} → ${frame}`).toBe(true);
    }
  });

  it("adds the money up correctly by the end", () => {
    const end = counters(1);
    expect(end.revenue - end.cost).toBe(end.profit);
    expect(end.tasksDone).toBe(end.tasksTotal);
    expect(counters(0)).toMatchObject({ revenue: 0, hours: 0 });
  });
});

describe("camera", () => {
  it("has keyframes in order and blends within 0–1", () => {
    for (let i = 1; i < CAMERA_KEYS.length; i++) expect(CAMERA_KEYS[i][0]).toBeGreaterThan(CAMERA_KEYS[i - 1][0]);
    for (const p of samples) {
      const { t } = cameraBlend(p);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThanOrEqual(1);
    }
  });

  it("makes room for whichever text is showing", () => {
    expect(overlayBlend(0)).toMatchObject({ from: "hero", to: "hero" });
    expect(overlayBlend(0.5)).toMatchObject({ from: "milestones", to: "milestones" });
    expect(overlayBlend(1)).toMatchObject({ from: "outro", to: "outro" });
    for (const p of samples) {
      const { from, to, t } = overlayBlend(p);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThanOrEqual(1);
      const shown = OVERLAYS.find(({ id }) => overlayOpacity(p, id) === 1);
      if (shown) expect(from === shown.id || to === shown.id, `p=${p}`).toBe(true);
    }
  });
});
