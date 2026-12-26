"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Lines, Model } from "./sketch";
import {
  CRANE_POSITION,
  DEPOT_HEADING,
  DEPOT_POSITION,
  GIRDER_Y,
  ROAD_LENGTH,
  ROAD_WIDTH,
  gateDistance,
  headingOf,
  rightOf,
  roadAt,
  tangentAt,
} from "./world";

/*
 * Every model is drawn from simple shapes, in metres, pointing along +x (front of a
 * vehicle at +x), with y up. The `draw…` functions are plain and never change, so
 * each model is only rebuilt when the palette does. Moving parts are handed to the
 * scene by name: `bind("cab")` is a ref callback that files the part under "cab".
 */

const SIDES = [1, -1];
const range = (n, from, step) => Array.from({ length: n }, (_, i) => from + i * step);

// ------------------------------------------------------------------ truck

const CAB_PROFILE = [
  [0.75, 1.3],
  [3.2, 1.3],
  [3.24, 2.3],
  [2.92, 3.72],
  [2.55, 3.9],
  [1.55, 4.55],
  [0.75, 4.55],
];

/** Cab: sloped windscreen, roof deflector, windows, grille, mirrors, exhaust. */
function drawCab(s, c) {
  s.profile(c.paper, CAB_PROFILE, 2.44);
  // windscreen, laid just above the sloped face
  const [x0, y0, x1, y1] = [3.215, 2.42, 2.965, 3.6];
  s.panel(c.glass, [
    [x0 + 0.015, y0, 1.08],
    [x0 + 0.015, y0, -1.08],
    [x1 + 0.015, y1, -1.02],
    [x1 + 0.015, y1, 1.02],
  ]);
  for (const side of SIDES) {
    const z = side * 1.235;
    s.panel(c.glass, [
      [2.02, 2.5, z],
      [3.0, 2.5, z],
      [2.78, 3.5, z],
      [2.02, 3.5, z],
    ]);
    // door, handle, and the seam of the sleeper behind it
    s.path([[1.86, 1.42, z], [1.86, 3.66, z], [2.84, 3.66, z], [3.12, 2.38, z], [3.1, 1.42, z], [1.86, 1.42, z]], { fine: true });
    s.line([1.98, 2.25, z], [2.3, 2.25, z]);
    s.line([1.55, 1.3, z], [1.55, 4.55, z], { fine: true });
    // mirror
    s.box(c.glass, [0.12, 0.62, 0.22], [3.14, 3.05, side * 1.42]);
    // headlight
    s.box(c.signal, [0.05, 0.16, 0.42], [3.24, 1.52, side * 0.88]);
  }
  for (const y of range(4, 1.78, 0.15)) s.line([3.245, y, -0.95], [3.245, y, 0.95]);
  s.rod(c.paper, 0.12, 1.9, "y", [0.52, 3.55, -1.02], { segments: 6 });
}

/** Chassis: rails, bumper, steps, tanks, fifth wheel, mudguards. */
function drawChassis(s, c) {
  s.box(c.paper, [6.0, 0.3, 0.95], [-0.2, 0.98, 0]);
  s.box(c.paper, [0.36, 0.62, 2.48], [3.12, 0.92, 0]);
  s.line([3.305, 0.9, -1.1], [3.305, 0.9, 1.1], { fine: true });
  for (const side of SIDES) {
    s.rod(c.paper, 0.36, 1.35, "x", [0.15, 0.98, side * 0.92], { segments: 8 });
    s.box(c.paper, [2.6, 0.06, 0.62], [-2.07, 1.16, side * 0.98]);
  }
  s.rod(c.tyre, 0.66, 0.12, "y", [-1.6, 1.24, 0]);
}

const WHEEL_RADIUS = 0.52;
/** Wheel with spokes, so you can see it turn. Its axle runs along z through the origin. */
function drawWheel(s, c, side, width) {
  s.rod(c.tyre, WHEEL_RADIUS, width, "z", [0, 0, 0]);
  const z = side * (width / 2 + 0.012);
  s.rod(c.paper, WHEEL_RADIUS * 0.62, 0.02, "z", [0, 0, z]);
  const face = z + side * 0.014;
  for (const a of range(3, 0, Math.PI / 3)) {
    const [x, y] = [Math.cos(a) * WHEEL_RADIUS * 0.6, Math.sin(a) * WHEEL_RADIUS * 0.6];
    s.line([x, y, face], [-x, -y, face]);
  }
}
const drawLeftSingle = (s, c) => drawWheel(s, c, -1, 0.36);
const drawRightSingle = (s, c) => drawWheel(s, c, 1, 0.36);
const drawLeftDual = (s, c) => drawWheel(s, c, -1, 0.66);
const drawRightDual = (s, c) => drawWheel(s, c, 1, 0.66);

/** One axle: two wheels. The scene spins them and slides them out for the exploded view. */
function Axle({ m, palette, x, dual, wheels }) {
  return (
    <group position={[x, WHEEL_RADIUS, 0]}>
      {SIDES.map((side) => (
        <group
          key={side}
          position={[0, 0, side * 1.0]}
          ref={(el) => {
            if (!el) return;
            el.userData = { side, home: side * 1.0 };
            wheels.current.add(el);
            return () => wheels.current.delete(el);
          }}
        >
          <Model
            m={m}
            palette={palette}
            draw={dual ? (side === 1 ? drawRightDual : drawLeftDual) : side === 1 ? drawRightSingle : drawLeftSingle}
          />
        </group>
      ))}
    </group>
  );
}

/** Cab-over tractor unit, 6.4 m long. Origin at the middle of its length. */
export function Tractor({ m, palette, bind, wheels, children }) {
  return (
    <group ref={bind("tractor")}>
      <group ref={bind("tractorBody")}>
        <Model groupRef={bind("chassis")} m={m} palette={palette} draw={drawChassis} />
        <Model groupRef={bind("cab")} m={m} palette={palette} draw={drawCab} />
      </group>
      <Axle m={m} palette={palette} x={2.1} wheels={wheels} />
      <Axle m={m} palette={palette} x={-1.4} dual wheels={wheels} />
      <Axle m={m} palette={palette} x={-2.75} dual wheels={wheels} />
      {children}
    </group>
  );
}

function drawTrailer(s, c) {
  for (const z of [0.55, -0.55]) s.box(c.paper, [12.6, 0.3, 0.2], [0, 1.43, z]);
  for (const x of range(10, -5.6, 1.25)) s.box(c.paper, [0.16, 0.14, 2.44], [x, 1.5, 0]);
  for (const z of SIDES) {
    s.box(c.paper, [0.16, 1.2, 0.16], [3.4, 0.72, z * 0.9]);
    s.box(c.paper, [0.4, 0.06, 0.4], [3.4, 0.1, z * 0.9]);
    s.box(c.signal, [0.05, 0.16, 0.4], [-6.33, 1.02, z * 0.95]);
  }
  s.box(c.paper, [0.12, 0.24, 2.44], [-6.26, 1.02, 0]);
}

/** Skeletal container trailer, 12.6 m. Origin at the middle of its length. */
export function Trailer({ m, palette, bind, wheels, children }) {
  return (
    <group ref={bind("trailer")}>
      <Model groupRef={bind("trailerBody")} m={m} palette={palette} draw={drawTrailer} />
      <Axle m={m} palette={palette} x={-3.1} dual wheels={wheels} />
      <Axle m={m} palette={palette} x={-4.45} dual wheels={wheels} />
      <Axle m={m} palette={palette} x={-5.8} dual wheels={wheels} />
      {children}
    </group>
  );
}

const BOX = { l: 12.19, h: 2.59, w: 2.44 };
const LOGO_HALF = 3.5; // corrugation stops either side of the logo

function drawContainer(s, color, { logo }) {
  const [hx, hy, hz] = [BOX.l / 2, BOX.h / 2, BOX.w / 2];
  s.box(color, [BOX.l, BOX.h, BOX.w], [0, 0, 0]);
  for (const side of SIDES) {
    const z = side * (hz + 0.01);
    for (const x of range(39, -hx + 0.42, 0.3)) {
      if (logo && Math.abs(x) < LOGO_HALF) continue;
      s.line([x, -hy + 0.18, z], [x, hy - 0.18, z], { fine: true });
    }
    for (const y of [hy - 0.18, -hy + 0.18]) s.line([-hx, y, z], [hx, y, z], { fine: true });
  }
  // roof ribs
  for (const x of range(7, -hx + 1.5, 1.53)) s.line([x, hy + 0.01, -hz + 0.12], [x, hy + 0.01, hz - 0.12], { fine: true });
  // doors at the back: the middle seam and locking bars
  const back = -hx - 0.01;
  s.line([back, -hy, 0], [back, hy, 0]);
  for (const z of [-0.85, -0.35, 0.35, 0.85]) s.line([back, -hy + 0.1, z], [back, hy - 0.1, z], { fine: true });
}
const drawCargo = (s, c) => drawContainer(s, c.signal, { logo: true });
const drawStacked = (s, c) => drawContainer(s, c.paper, { logo: false });

/** The project itself: the one orange thing on the sheet. Origin at its centre. */
export function Cargo({ m, palette, groupRef, font }) {
  const logo = useTextTexture("ONEFLOW", { width: 1024, height: 220, font: `800 190px ${font}`, color: palette.onSignal });
  return (
    <Model groupRef={groupRef} m={m} palette={palette} draw={drawCargo}>
      {SIDES.map((side) => (
        <mesh key={side} position={[0, 0, side * (BOX.w / 2 + 0.03)]} rotation={[0, side === 1 ? 0 : Math.PI, 0]}>
          <planeGeometry args={[6.6, 1.42]} />
          <meshBasicMaterial map={logo} transparent />
        </mesh>
      ))}
    </Model>
  );
}

/** Text on a transparent canvas, for signs and the container. */
function useTextTexture(text, { width, height, font, color }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = font;
    if ("letterSpacing" in ctx) ctx.letterSpacing = "-0.03em";
    ctx.fillText(text, width / 2, height / 2 + height * 0.04, width);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, [text, width, height, font, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

// ------------------------------------------------------------------ yard

/** Cantilever crane: legs behind the truck, arms reaching over it, one long bar above. */
function drawCrane(s, c) {
  const top = GIRDER_Y;
  for (const x of [-5.4, 5.4]) {
    s.box(c.paper, [0.6, top + 0.7, 0.6], [x, (top + 0.7) / 2, -6.4]);
    s.box(c.paper, [1.5, 0.35, 2.4], [x, 0.175, -6.4]);
    s.box(c.paper, [0.5, 0.6, 7.2], [x, top + 1.0, -3.1]);
    s.line([x, top - 2.6, -6.1], [x, top + 0.7, -2.9]);
  }
  s.box(c.paper, [11.4, 0.4, 0.4], [0, 3.2, -6.4]);
  s.box(c.paper, [13.4, 0.75, 1.5], [0, top + 0.375, 0]);
}
function drawSpreader(s, c) {
  s.box(c.paper, [11.9, 0.22, 2.2], [0, 0, 0]);
  s.line([-5.9, 0.12, 0], [5.9, 0.12, 0], { fine: true });
}

const DASH = { on: 0.34, step: 0.58 };
/**
 * Dashed drop lines hanging from `columns` ([x, z] points). `setDrop` shows only as
 * many dashes as the line is long, so the dashes never stretch.
 */
function DropLines({ columns, length, material, objectRef }) {
  const build = () =>
    range(Math.ceil(length / DASH.step), 0, -DASH.step).flatMap((y) =>
      columns.flatMap(([x, z]) => [x, y, z, x, y - DASH.on, z])
    );
  return (
    <Lines
      build={build}
      material={material}
      objectRef={(el) => {
        if (el) el.userData.columns = columns.length;
        objectRef(el);
      }}
    />
  );
}
export function setDrop(lines, top, bottom) {
  const dashes = Math.max(0, Math.floor((top - bottom) / DASH.step + 0.4));
  lines.position.y = top;
  lines.geometry.instanceCount = dashes * lines.userData.columns;
  lines.visible = dashes > 0;
}

const HOIST_COLUMNS = [-5, 5].flatMap((x) => [-0.8, 0.8].map((z) => [x, z]));

/** Crane over the waiting truck. The scene moves the spreader and its drop lines. */
export function Crane({ m, palette, bind }) {
  return (
    <group position={CRANE_POSITION.toArray()}>
      <Model m={m} palette={palette} draw={drawCrane} />
      <Model groupRef={bind("spreader")} m={m} palette={palette} draw={drawSpreader} />
      <DropLines columns={HOIST_COLUMNS} length={GIRDER_Y} material={m.signal} objectRef={bind("hoist")} />
    </group>
  );
}

const GUIDE_COLUMNS = [
  [0.9, 1.1],
  [3.1, 1.1],
  [3.1, -1.1],
  [0.9, -1.1],
];
/** Dashed lines between a lifted cab and its place, in the tractor's own space. */
export function CabGuides({ m, bind }) {
  return <DropLines columns={GUIDE_COLUMNS} length={5} material={m.signal} objectRef={bind("guides")} />;
}

const STACKS = [
  [-9, 16.5, 1],
  [-23, 16.5, 2],
  [-23, 20, 1],
  [-46, -14, 3],
];
/** Other projects' containers, waiting their turn around the yard. */
export function ContainerStacks({ m, palette }) {
  return STACKS.flatMap(([x, z, levels]) =>
    range(levels, 1.3, 2.6).map((y) => (
      <Model key={`${x},${z},${y}`} m={m} palette={palette} draw={drawStacked} position={[x, y, z]} />
    ))
  );
}

// ------------------------------------------------------------------ road

/** The road ribbon with its edges, and a dashed centre line still to be driven. */
export function Road({ m, palette }) {
  const surface = useMemo(() => {
    const steps = 400;
    const half = ROAD_WIDTH / 2;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= steps; i++) {
      const d = (i / steps) * ROAD_LENGTH;
      const p = roadAt(d);
      const r = rightOf(tangentAt(d));
      pos.push(p.x - r.x * half, 0.02, p.z - r.z * half, p.x + r.x * half, 0.02, p.z + r.z * half);
      if (i < steps) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geometry.setIndex(idx);
    return geometry;
  }, []);
  useEffect(() => () => surface.dispose(), [surface]);

  return (
    <group>
      <mesh geometry={surface}>
        <meshBasicMaterial color={palette.road} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={2} />
      </mesh>
      <Lines build={roadEdges} material={m.ink} />
      <Lines build={roadDashes} material={m.ahead} />
    </group>
  );
}

function roadEdges() {
  const points = [];
  const steps = 300;
  for (const side of SIDES) {
    let last = null;
    for (let i = 0; i <= steps; i++) {
      const d = (i / steps) * ROAD_LENGTH;
      const p = roadAt(d).addScaledVector(rightOf(tangentAt(d)), (side * ROAD_WIDTH) / 2);
      if (last) points.push(last.x, 0.04, last.z, p.x, 0.04, p.z);
      last = p;
    }
  }
  return points;
}

function roadDashes() {
  return range(Math.floor(ROAD_LENGTH / 5), 1, 5).flatMap((d) => {
    const [a, b] = [roadAt(d), roadAt(d + 2.4)];
    return [a.x, 0.045, a.z, b.x, 0.045, b.z];
  });
}

/** The orange line the truck leaves behind it: one segment per metre, revealed by the scene. */
export function Route({ m, from, to, objectRef }) {
  const build = () =>
    range(Math.floor(to - from), from, 1).flatMap((d) => {
      const [a, b] = [roadAt(d), roadAt(d + 1)];
      return [a.x, 0.07, a.z, b.x, 0.07, b.z];
    });
  return <Lines build={build} material={m.route} objectRef={objectRef} />;
}

/** Hairline grid on the ground, so movement reads even on the empty parts of the sheet. */
export function SheetGrid({ m }) {
  return <Lines build={gridLines} material={m.ghost} />;
}
function gridLines() {
  const [x0, x1, z0, z1, step] = [-160, 340, -260, 120, 20];
  const points = [];
  // Small crosses where the grid lines would meet: quieter than full lines.
  for (let x = x0; x <= x1; x += step) {
    for (let z = z0; z <= z1; z += step) {
      points.push(x - 0.9, 0, z, x + 0.9, 0, z, x, 0, z - 0.9, x, 0, z + 0.9);
    }
  }
  return points;
}

/** Pen strokes streaming off the back of the trailer; the scene stretches them with speed. */
export function SpeedStrokes({ m, objectRef }) {
  return <Lines build={speedStrokes} material={m.ink} objectRef={objectRef} visible={false} />;
}
function speedStrokes() {
  const strokes = [
    [0.6, 1.25, 0.7],
    [1.7, 1.3, 1],
    [2.7, 1.25, 0.55],
    [3.7, 1.3, 0.85],
    [4.3, 0.3, 0.6],
    [4.3, -0.8, 0.95],
  ];
  return strokes.flatMap(([y, z, length]) => [0, y, z, -length, y, z]);
}

// ------------------------------------------------------------------ town

// [distance along the road, metres to its left, width, height, depth]
const BLOCKS = [
  [112, 22, 11, 9, 9],
  [134, 34, 9, 15, 9],
  [150, 21, 12, 6, 8],
  [196, 24, 10, 12, 10],
  [214, 40, 9, 7, 12],
  [232, 27, 11, 17, 10],
  [256, 22, 9, 9, 11],
  [276, 28, 12, 12, 9],
  [318, 22, 12, 8, 9],
  [338, 27, 9, 14, 9],
];
function drawBlock(s, c, [w, h, d]) {
  s.box(c.paper, [w, h, d], [0, h / 2, 0]);
  for (let y = 1.6; y < h - 0.6; y += 1.5) {
    for (const side of SIDES) {
      s.line([-w / 2 + 0.7, y, side * (d / 2 + 0.02)], [w / 2 - 0.7, y, side * (d / 2 + 0.02)], { fine: true });
      s.line([side * (w / 2 + 0.02), y, -d / 2 + 0.7], [side * (w / 2 + 0.02), y, d / 2 - 0.7], { fine: true });
    }
  }
}
/** Every block in one sketch, so the whole town is a single mesh. */
function drawTown(s, c) {
  for (const [distance, offset, ...size] of BLOCKS) {
    const at = roadAt(distance).addScaledVector(rightOf(tangentAt(distance)), -offset);
    const lists = [s.positions, s.ink, s.fine];
    const starts = lists.map((list) => list.length);
    drawBlock(s, c, size);
    lists.forEach((list, k) => {
      for (let i = starts[k]; i < list.length; i += 3) {
        list[i] += at.x;
        list[i + 2] += at.z;
      }
    });
  }
}
export function Town({ m, palette }) {
  return <Model m={m} palette={palette} draw={drawTown} />;
}

// ------------------------------------------------------------------ milestones & depot

const GATE_HALF = ROAD_WIDTH / 2 + 0.9;
function drawGate(s, c) {
  for (const side of SIDES) {
    s.box(c.paper, [0.45, 7.2, 0.45], [0, 3.6, side * GATE_HALF]);
    s.box(c.paper, [1.1, 0.3, 1.1], [0, 0.15, side * GATE_HALF]);
  }
  s.box(c.paper, [0.5, 0.5, GATE_HALF * 2 + 0.6], [0, 7.2, 0]);
}
function drawBarrier(s, c) {
  const length = GATE_HALF * 2 - 0.4;
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    s.box(i % 2 ? c.paper : c.signal, [0.26, 0.3, length / stripes], [0, 0, (length * (i + 0.5)) / stripes]);
  }
}

/**
 * A gate over the road with a status sign. The scene recolours `signRef` when the
 * truck passes and lifts `barrierRef` (Blocked gate only).
 */
export function Gate({ m, palette, gate, signRef, barrierRef, font }) {
  const { position, heading } = useMemo(() => {
    const d = gateDistance(gate);
    return { position: roadAt(d).toArray(), heading: headingOf(tangentAt(d)) };
  }, [gate]);
  const label = useTextTexture(gate.label, { width: 1024, height: 170, font: `700 128px ${font}`, color: palette.paper });
  return (
    <group position={position} rotation={[0, heading, 0]}>
      <Model m={m} palette={palette} draw={drawGate} />
      <mesh position={[0, 6.05, 0]}>
        <boxGeometry args={[0.3, 1.55, 8]} />
        <meshBasicMaterial ref={signRef} color={palette.ink} />
      </mesh>
      {SIDES.map((side) => (
        <mesh key={side} position={[side * 0.18, 6.05, 0]} rotation={[0, (side * Math.PI) / 2, 0]}>
          <planeGeometry args={[7.4, 1.23]} />
          <meshBasicMaterial map={label} transparent />
        </mesh>
      ))}
      {gate.barrier && (
        <Model groupRef={barrierRef} m={m} palette={palette} draw={drawBarrier} position={[0.6, 1.25, -GATE_HALF + 0.2]} />
      )}
    </group>
  );
}

/** Depot: loading door facing the truck (-x), sign over it, ribbed walls. */
function drawDepot(s, c) {
  s.box(c.paper, [20, 9.5, 26], [11, 4.75, 0]);
  s.box(c.paper, [20.8, 0.6, 26.8], [11, 9.8, 0]);
  const face = 0.98;
  const quad = (z0, z1, y0, y1) => [
    [face, y0, z0],
    [face, y0, z1],
    [face, y1, z1],
    [face, y1, z0],
  ];
  // apron between the end of the road and the door
  s.panel(c.road, [
    [-4, 0.03, -4.5],
    [-4, 0.03, 4.5],
    [face, 0.03, 4.5],
    [face, 0.03, -4.5],
  ]);
  s.panel(c.tyre, quad(-3.6, 3.6, 0, 5.6));
  for (const side of SIDES) {
    s.panel(c.paper, quad(side * 5.4, side * 10.8, 0, 4.4));
    for (const y of range(5, 0.8, 0.75)) s.line([face - 0.01, y, side * 5.4], [face - 0.01, y, side * 10.8], { fine: true });
    s.box(c.signal, [0.2, 0.5, 0.5], [0.85, 6.2, side * 4.1]);
  }
  for (const side of SIDES) {
    for (const x of range(12, 2.5, 1.55)) s.line([x, 0.2, side * 13.02], [x, 9.3, side * 13.02], { fine: true });
  }
}
/** Where the truck delivers and the invoice goes out. */
export function Depot({ m, palette, bind, font }) {
  const idle = useTextTexture("DEPOT", { width: 1024, height: 200, font: `800 170px ${font}`, color: palette.ink });
  const sent = useTextTexture("INVOICE SENT", { width: 1024, height: 200, font: `800 132px ${font}`, color: palette.onSignal });
  return (
    <group position={DEPOT_POSITION.toArray()} rotation={[0, DEPOT_HEADING, 0]}>
      <Model m={m} palette={palette} draw={drawDepot} />
      <group position={[0.9, 7.85, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh ref={bind("depotIdle")}>
          <planeGeometry args={[11, 2.15]} />
          <meshBasicMaterial map={idle} transparent />
        </mesh>
        <group ref={bind("depotSent")} visible={false}>
          <mesh>
            <planeGeometry args={[12.4, 2.3]} />
            <meshBasicMaterial color={palette.signal} />
          </mesh>
          <mesh position={[0, 0, 0.05]}>
            <planeGeometry args={[11, 2.15]} />
            <meshBasicMaterial map={sent} transparent />
          </mesh>
        </group>
      </group>
    </group>
  );
}
