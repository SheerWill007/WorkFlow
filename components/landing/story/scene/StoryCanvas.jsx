"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  CabGuides,
  Cargo,
  ContainerStacks,
  Crane,
  Depot,
  Gate,
  Road,
  Route,
  SheetGrid,
  SpeedStrokes,
  Town,
  Tractor,
  Trailer,
  setDrop,
} from "./models";
import { useSketchMaterials } from "./sketch";
import { CALLOUTS } from "../callouts";
import {
  CRANE,
  GATES,
  barrierLift,
  cameraBlend,
  clamp01,
  craneState,
  invoiceSent,
  lerp,
  overlayBlend,
  partSpread,
  smoothstep,
  truckAlongRoad,
} from "../timeline";
import {
  CRANE_POSITION,
  DEPOT_POSITION,
  DRIVE_END,
  DRIVE_START,
  FIFTH_WHEEL_BEHIND_FRONT,
  GIRDER_Y,
  KINGPIN_FROM_TRAILER_FRONT,
  ROAD_LENGTH,
  ROUTE_CENTER,
  TRACTOR_LENGTH,
  TRAILER_LENGTH,
  frontDistance,
  gateDistance,
  headingOf,
  rightOf,
  roadAt,
  tangentAt,
} from "./world";

const PALETTES = {
  light: {
    paper: "#f7f5ef",
    ink: "#262624",
    ghost: "#cdcac1",
    signal: "#ff4a1c",
    onSignal: "#262624",
    glass: "#3a3a37",
    tyre: "#262624",
    road: "#e8e5dd",
    toneFront: 0.93,
    toneEnd: 0.79,
  },
  // The same drawing as a negative: light pen on dark paper.
  dark: {
    paper: "#34332f",
    ink: "#e9e6dd",
    ghost: "#45443f",
    signal: "#ff5a2e",
    onSignal: "#1b1b19",
    glass: "#0f0f0e",
    tyre: "#11110f",
    road: "#23221f",
    toneFront: 0.72,
    toneEnd: 0.5,
  },
};

const TRAILER_REAR_AXLE_FROM_KINGPIN = TRAILER_LENGTH / 2 - KINGPIN_FROM_TRAILER_FRONT + 4.45;
const KINGPIN_TO_TRAILER_CENTER = TRAILER_LENGTH / 2 - KINGPIN_FROM_TRAILER_FRONT;
const ROAD_END_DIR = tangentAt(ROAD_LENGTH - 1).clone();
const ROUTE_START = DRIVE_START - 14;

// ------------------------------------------------------------------ camera

const DEG = Math.PI / 180;
const ISO = Math.atan(1 / Math.SQRT2) / DEG; // the true isometric tilt, about 35.3°
const CAMERA_DISTANCE = 600;

/**
 * The shots: compass angle and tilt of the view (degrees), and the area to fit on
 * screen (metres). Where each one points is worked out per frame in `aim`.
 */
const SHOTS = {
  yard: { azimuth: 45, tilt: ISO, w: 23, h: 15.5 },
  parts: { azimuth: 45, tilt: ISO, w: 23, h: 16.5 },
  ride: { azimuth: 45, tilt: ISO, w: 25, h: 15 },
  gates: { azimuth: 45, tilt: ISO, w: 38, h: 25 },
  dock: { azimuth: -45, tilt: ISO, w: 50, h: 28 },
  map: { azimuth: 0, tilt: 90, w: 345, h: 152 },
};

/** A spring that settles on its target. `ratio` 1 = no overshoot, lower = bouncier. */
function spring(state, target, frequency, ratio, dt) {
  const w = frequency * Math.PI * 2;
  state.v += (w * w * (target - state.x) - 2 * ratio * w * state.v) * dt;
  state.x += state.v * dt;
  return state.x;
}

// ------------------------------------------------------------------ callouts

const MAP_POINTS = {
  mapPlan: roadAt(DRIVE_START - 6).clone(),
  mapExecute: roadAt(228).clone(),
  mapBill: roadAt(DRIVE_END).clone(),
};
const GATE_POINTS = Object.fromEntries(
  GATES.map((g) => {
    const d = gateDistance(g);
    // the end of the crossbar on the right of the road, facing the camera
    return [g.id, roadAt(d).addScaledVector(rightOf(tangentAt(d)), 5.4).setY(7.2)];
  })
);

// ------------------------------------------------------------------ scene

function Scene({ progressRef, framesRef, calloutRefs, scaleRef, palette, reduced, font, onReady }) {
  const m = useSketchMaterials(palette);
  const nodes = useRef({}); // every moving part, by name
  const bind = (name) => (el) => {
    nodes.current[name] = el;
  };
  const wheels = useRef(new Set());
  const signs = useRef([]);
  const sim = useRef(null);
  const signColors = useMemo(() => ({ on: new THREE.Color(palette.signal), off: new THREE.Color(palette.ink) }), [palette]);

  const v = useMemo(
    () => ({
      p: new THREE.Vector3(),
      t: new THREE.Vector3(),
      kingpin: new THREE.Vector3(),
      rear: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      follow: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      look: new THREE.Vector3(),
      point: new THREE.Vector3(),
    }),
    []
  );

  /** The point a shot looks at. */
  function aim(name, out) {
    switch (name) {
      case "yard":
        return out.set(CRANE_POSITION.x + 2.6, 5.1, CRANE_POSITION.z - 0.8);
      case "parts":
        return out.set(CRANE_POSITION.x + 3, 5.2, CRANE_POSITION.z);
      case "ride":
        return out.copy(v.follow).setY(2);
      case "gates":
        return out.copy(v.ahead).setY(2.5);
      case "dock":
        // Lead the truck toward the depot, but never so far that it drops out of view.
        return out.copy(DEPOT_POSITION).addScaledVector(ROAD_END_DIR, -3).sub(v.follow).clampLength(0, 15).add(v.follow).setY(4);
      default:
        return out.copy(ROUTE_CENTER);
    }
  }

  useFrame((state, delta) => {
    const { camera, size } = state;
    const n = nodes.current;
    const { width, height } = size;
    const goal = progressRef.current ?? 0;

    // --- time: everything with weight runs on springs, integrated in small steps so they stay stable
    if (!sim.current) {
      const front = frontDistance(truckAlongRoad(goal));
      sim.current = {
        progress: { x: goal, v: 0 },
        camera: { x: front, v: 0 },
        pitch: { x: 0, v: 0 },
        roll: { x: 0, v: 0 },
        heave: { x: 0, v: 0 },
        front,
        speed: 0,
        heading: 0,
        loaded: craneState(goal).containerOnTruck,
        intro: reduced || goal > 0.03 ? 1 : 0,
      };
      onReady?.();
    }
    const s = sim.current;
    const dt = Math.min(delta, 0.1);
    const steps = Math.max(1, Math.ceil(dt / 0.012));

    if (reduced) {
      s.progress.x = goal;
    } else {
      // The truck has mass: it eases toward the scroll position and glides to a stop.
      for (let i = 0; i < steps; i++) spring(s.progress, goal, 1.25, 1, dt / steps);
      s.intro = Math.min(1, s.intro + dt / 1.5);
    }
    const p = clamp01(s.progress.x);

    // --- truck along the road
    const front = frontDistance(truckAlongRoad(p));
    const center = front - TRACTOR_LENGTH / 2;
    roadAt(center, v.p);
    tangentAt(center, v.t);
    const heading = headingOf(v.t);
    n.tractor.position.copy(v.p);
    n.tractor.rotation.y = heading;

    // The trailer hangs off the fifth wheel and follows the road behind it.
    v.kingpin.copy(v.p).addScaledVector(v.t, -(FIFTH_WHEEL_BEHIND_FRONT - TRACTOR_LENGTH / 2));
    roadAt(front - FIFTH_WHEEL_BEHIND_FRONT - TRAILER_REAR_AXLE_FROM_KINGPIN, v.rear);
    v.dir.copy(v.kingpin).sub(v.rear).setY(0).normalize();
    n.trailer.position.copy(v.kingpin).addScaledVector(v.dir, -KINGPIN_TO_TRAILER_CENTER).setY(0);
    n.trailer.rotation.y = headingOf(v.dir);

    // --- weight: squat under power, dive under braking, lean out of bends
    const crane = craneState(p);
    if (reduced) {
      s.camera.x = front;
      s.speed = 0;
    } else {
      const speed = (front - s.front) / Math.max(dt, 0.001);
      const eased = s.speed + (speed - s.speed) * (1 - Math.exp(-dt * 10));
      const push = THREE.MathUtils.clamp((eased - s.speed) / Math.max(dt, 0.001) / 60, -1, 1);
      const turn = THREE.MathUtils.clamp(((heading - s.heading) / Math.max(dt, 0.001)) * eased * 0.05, -1, 1);
      if (crane.containerOnTruck !== s.loaded) s.heave.v += crane.containerOnTruck ? -1.9 : 1.1;
      for (let i = 0; i < steps; i++) {
        spring(s.camera, front, 0.75, 1, dt / steps);
        spring(s.pitch, push * 0.075, 1.5, 0.32, dt / steps);
        spring(s.roll, turn * 0.09, 1.2, 0.4, dt / steps);
        spring(s.heave, 0, 2.1, 0.22, dt / steps);
      }
      s.speed = eased;
    }
    s.front = front;
    s.heading = heading;
    s.loaded = crane.containerOnTruck;
    const speed = Math.abs(s.speed);
    const rumble = Math.sin(front * 1.9) * 0.022 * clamp01(speed / 14);
    const heave = THREE.MathUtils.clamp(s.heave.x, -0.22, 0.22) + rumble;

    n.tractorBody.rotation.set(s.roll.x, 0, s.pitch.x);
    n.tractorBody.position.y = heave * 0.6;
    n.trailerBody.rotation.set(s.roll.x * 1.15, 0, s.pitch.x * 0.35);

    // --- the exploded view (also how the drawing first arrives)
    const arrive = 1 - Math.pow(1 - s.intro, 4);
    const spread = (part) => Math.max(partSpread(p, part), 1 - arrive);
    const cabLift = spread("cab");
    n.cab.position.set(cabLift * 1.5, cabLift * 3.1, 0);
    n.cab.rotation.z = s.pitch.x * 0.7;
    n.chassis.position.set(spread("chassis") * 0.7, spread("chassis") * 1.15, 0);
    n.trailerBody.position.set(-spread("trailer") * 1.6, heave + spread("trailer") * 1.75, 0);
    for (const wheel of wheels.current) {
      wheel.rotation.z = -front / 0.52;
      wheel.position.z = wheel.userData.home + wheel.userData.side * spread("wheels") * 1.9;
    }
    // Dashed guides from the lifted cab down to its place.
    n.guides.position.x = cabLift * 0.75;
    setDrop(n.guides, 1.3 + cabLift * 3.1, 1.35);

    // --- crane and container
    n.spreader.position.y = crane.spreaderY;
    setDrop(n.hoist, GIRDER_Y, crane.spreaderY + 0.12);
    const cargo = n.cargo;
    cargo.rotation.order = "YXZ";
    if (crane.containerOnTruck) {
      cargo.position.copy(n.trailer.position).setY(CRANE.bedY + heave);
      cargo.rotation.set(s.roll.x * 1.15, n.trailer.rotation.y, s.pitch.x * 0.35);
    } else {
      // Hanging, it sways a little until it's nearly down.
      const loose = reduced ? 0 : smoothstep(CRANE.bedY + 0.3, CRANE.hangY, crane.containerY);
      const sway = Math.sin(state.clock.elapsedTime * 1.1) * 0.012 * loose;
      cargo.position.set(CRANE_POSITION.x, crane.containerY, CRANE_POSITION.z + sway * 6);
      cargo.rotation.set(sway, 0, 0);
    }

    // --- what it leaves behind: the route, and pen strokes when it's quick
    const drawn = Math.max(0, Math.floor(front - TRACTOR_LENGTH - ROUTE_START));
    n.route.geometry.instanceCount = drawn;
    n.route.visible = drawn > 0 && p > 0.2;
    const strokes = n.strokes;
    const rush = clamp01((speed - 5) / 26);
    strokes.visible = rush > 0.02;
    strokes.scale.x = 0.001 + rush * 9;
    strokes.position.set(-TRAILER_LENGTH / 2 - 0.7, 0, 0);

    // --- milestones
    GATES.forEach((gate, i) => signs.current[i]?.color.copy(front >= gateDistance(gate) - 1 ? signColors.on : signColors.off));
    if (n.barrier) n.barrier.rotation.x = -barrierLift(p) * 1.35;
    const sent = invoiceSent(p);
    n.depotSent.visible = sent;
    n.depotIdle.visible = !sent;

    // --- camera: slides over the sheet, a beat behind the truck
    const lag = THREE.MathUtils.clamp(s.camera.x - front, -4.5, 4.5);
    roadAt(front + lag - 8, v.follow);
    roadAt(front + lag + 1, v.ahead);
    const shot = cameraBlend(p);
    const from = SHOTS[shot.from];
    const to = SHOTS[shot.to];
    aim(shot.from, v.a);
    aim(shot.to, v.b);
    v.look.lerpVectors(v.a, v.b, shot.t);

    // The part of the screen the current text leaves free, and how many px a metre gets there.
    const frame = freeFrame(framesRef.current, p, width, height);
    const fit = (area) => Math.min(frame.w / area.w, frame.h / area.h);
    camera.zoom = Math.exp(lerp(Math.log(fit(from)), Math.log(fit(to)), shot.t));

    const azimuth = lerp(from.azimuth, to.azimuth, shot.t) * DEG;
    const tilt = lerp(from.tilt, to.tilt, shot.t) * DEG;
    const [sa, ca, st, ct] = [Math.sin(azimuth), Math.cos(azimuth), Math.sin(tilt), Math.cos(tilt)];
    camera.position.set(sa * ct, st, ca * ct).multiplyScalar(CAMERA_DISTANCE).add(v.look);
    camera.up.set(-sa * st, ct, -ca * st); // stays defined when looking straight down
    camera.lookAt(v.look);
    camera.setViewOffset(width, height, width / 2 - (frame.x + frame.w / 2), height / 2 - (frame.y + frame.h / 2), width, height);
    camera.updateMatrixWorld();

    // Zoomed right out, fine detail would turn to mush: fade it and thin the pens.
    const near = smoothstep(5, 15, camera.zoom);
    setPenDetail(m, near);
    writeScale(scaleRef.current, camera.zoom);

    // --- callouts
    const compact = width < 768 ? 0.6 : 1;
    for (const callout of CALLOUTS) {
      const tag = calloutRefs.current[callout.id];
      if (!tag) continue;
      const [start, end] = callout.show;
      const shown = smoothstep(start, start + 0.012, p) * (1 - smoothstep(end - 0.012, end, p)) * smoothstep(0.75, 1, s.intro);
      anchorOf(callout.id, n, v.point);
      v.point.project(camera);
      const x = ((v.point.x + 1) / 2) * width;
      const y = ((1 - v.point.y) / 2) * height;
      const inside = smoothstep(0, 60, Math.min(x, width - x, y, height - y)); // fades as its anchor leaves
      fade(tag.root, shown * inside);
      if (shown * inside < 0.01) continue;
      const [dx, dy] = [callout.at[0] * compact, callout.at[1] * compact];
      placeCallout(tag, x, y, dx, dy, width);
      if (callout.gate) markPassed(tag.root, front >= gateDistance(callout.gate) - 1);
    }
  });

  return (
    <>
      <SheetGrid m={m} />
      <Road m={m} palette={palette} />
      <Route m={m} from={ROUTE_START} to={DRIVE_END} objectRef={bind("route")} />
      <Town m={m} palette={palette} />
      <ContainerStacks m={m} palette={palette} />
      <Crane m={m} palette={palette} bind={bind} />
      <Tractor m={m} palette={palette} bind={bind} wheels={wheels}>
        <CabGuides m={m} bind={bind} />
      </Tractor>
      <Trailer m={m} palette={palette} bind={bind} wheels={wheels}>
        <SpeedStrokes m={m} objectRef={bind("strokes")} />
      </Trailer>
      <Cargo m={m} palette={palette} groupRef={bind("cargo")} font={font} />
      {GATES.map((gate, i) => (
        <Gate
          key={gate.id}
          m={m}
          palette={palette}
          gate={gate}
          font={font}
          signRef={(el) => {
            signs.current[i] = el;
          }}
          barrierRef={gate.barrier ? bind("barrier") : undefined}
        />
      ))}
      <Depot m={m} palette={palette} bind={bind} font={font} />
    </>
  );
}

/** World position a callout points at. */
function anchorOf(id, n, out) {
  switch (id) {
    case "cargo":
      return out.set(-5.7, 0.7, 1.25).applyMatrix4(n.cargo.matrixWorld);
    case "partCargo":
      return out.set(-4.6, 0.5, 1.25).applyMatrix4(n.cargo.matrixWorld);
    case "tractor":
    case "partCab":
      return out.set(3.25, 1.9, -1.1).applyMatrix4(n.cab.matrixWorld);
    case "partTrailer":
      return out.set(-4.6, 1.4, 1.2).applyMatrix4(n.trailerBody.matrixWorld);
    default:
      return out.copy(MAP_POINTS[id] ?? GATE_POINTS[id]);
  }
}

/** Fade fine lines out and thin the ink as the view zooms out (`near` 1 → 0). */
function setPenDetail(m, near) {
  m.fine.opacity = 0.55 * near;
  m.fine.visible = near > 0.02;
  m.ink.linewidth = lerp(0.7, 1.15, near);
}

/** Show the drawing's true scale in the title block (CSS defines 96 px as 25.4 mm). */
function writeScale(node, pxPerMetre) {
  if (!node) return;
  const text = `Scale 1:${Math.round(3779.5 / pxPerMetre / 5) * 5}`;
  if (node.textContent !== text) node.textContent = text;
}

/** Blend between the free areas of the two overlays either side of p. */
function freeFrame(frames, p, width, height) {
  const whole = { x: 0, y: 0, w: width, h: height };
  const { from, to, t } = overlayBlend(p);
  const a = frames?.[from] ?? whole;
  const b = frames?.[to] ?? whole;
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) };
}

const fade = (node, opacity) => {
  node.style.opacity = opacity.toFixed(3);
};
const markPassed = (node, passed) => {
  node.dataset.on = String(passed);
};

/** Draw a callout: dot on the thing, a slanted leader, a level run-in, then the tag (kept on screen). */
function placeCallout({ line, tag, dot, width: tagWidth }, x, y, dx, dy, width) {
  const run = dx < 0 ? -14 : dx > 0 ? 14 : 0;
  const left = x + dx - (dx < 0 ? tagWidth : dx > 0 ? 0 : tagWidth / 2);
  const kept = THREE.MathUtils.clamp(left, 12, Math.max(12, width - tagWidth - 12));
  const end = x + dx + kept - left;
  dot.setAttribute("cx", x);
  dot.setAttribute("cy", y);
  line.setAttribute("points", `${x},${y} ${end - run},${y + dy} ${end},${y + dy}`);
  tag.style.transform = `translate(${kept}px, ${y + dy}px) translateY(-50%)`;
}

/**
 * The 3D canvas for the truck story. `progressRef.current` (0–1) drives everything;
 * `framesRef.current` says which part of the screen each text overlay leaves free;
 * `active` pauses rendering entirely while the story is off screen.
 */
export default function StoryCanvas({ progressRef, framesRef, calloutRefs, scaleRef, isDark, reduced, active, onReady }) {
  const [font, setFont] = useState(null);

  // Draw sign text with the site's display font, once it has loaded.
  useEffect(() => {
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (cancelled) return;
      const family = getComputedStyle(document.body).getPropertyValue("--font-inter-tight").trim();
      setFont(family || "sans-serif");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!font) return null;

  return (
    <Canvas
      orthographic
      flat
      dpr={[1, 2]}
      frameloop={active ? "always" : "never"}
      camera={{ near: 1, far: 1600, position: [300, 300, 300], zoom: 30 }}
      gl={{ antialias: true, alpha: true }}
      aria-hidden="true"
    >
      <Scene
        progressRef={progressRef}
        framesRef={framesRef}
        calloutRefs={calloutRefs}
        scaleRef={scaleRef}
        palette={isDark ? PALETTES.dark : PALETTES.light}
        reduced={reduced}
        font={font}
        onReady={onReady}
      />
    </Canvas>
  );
}
