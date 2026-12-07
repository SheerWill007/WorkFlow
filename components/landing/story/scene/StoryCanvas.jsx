"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Grid, Lightformer } from "@react-three/drei";
import { Container, ContainerStacks, Crane, Depot, Gate, Lamps, Road, Tractor, Trailer, useMaterials } from "./models";
import { GATES, barrierLift, cameraBlend, craneState, framingShift, invoiceSent, truckAlongRoad } from "../timeline";
import {
  CRANE_POSITION,
  DEPOT_POSITION,
  FIFTH_WHEEL_BEHIND_FRONT,
  ROAD_LENGTH,
  ROUTE_CENTER,
  TRACTOR_LENGTH,
  TRAILER_LENGTH,
  KINGPIN_FROM_TRAILER_FRONT,
  frontDistance,
  gateDistance,
  headingOf,
  rightOf,
  roadAt,
  tangentAt,
} from "./world";

const PALETTES = {
  dark: {
    bg: "#07080a",
    ground: "#101317",
    gridCell: "#1c2026",
    gridSection: "#3a2a1e",
    cab: "#1f232a",
    container: "#d9531a",
    containerDark: "#244d72",
    steel: "#4a515c",
    crane: "#c9ced6",
    road: "#272b32",
    marking: "#d9dce1",
    building: "#1a1e25",
    buildingTrim: "#2c323b",
    signOff: "#2a2e35",
    brand: "#ff6a2b",
    labelOff: "#5b616b",
  },
  light: {
    bg: "#f5f6f3",
    ground: "#eceee9",
    gridCell: "#dfe2dc",
    gridSection: "#e9cdb9",
    cab: "#22262d",
    container: "#e2500e",
    containerDark: "#2b5f8e",
    steel: "#7b828c",
    crane: "#3a3f47",
    road: "#3b3f46",
    marking: "#f4f4f2",
    building: "#cfd3d6",
    buildingTrim: "#9aa1a9",
    signOff: "#c9ccd1",
    brand: "#e2500e",
    labelOff: "#8d939b",
  },
};

const TRAILER_REAR_AXLE_FROM_KINGPIN = TRAILER_LENGTH / 2 - KINGPIN_FROM_TRAILER_FRONT + 4.45;
const KINGPIN_TO_TRAILER_CENTER = TRAILER_LENGTH / 2 - KINGPIN_FROM_TRAILER_FRONT;
const GIRDER_Y = 13;
const SUN_OFFSET = new THREE.Vector3(-45, 70, 40);
const ROAD_END_DIR = tangentAt(ROAD_LENGTH - 1).clone();
const ROAD_END_RIGHT = rightOf(ROAD_END_DIR).clone();

function Scene({ progressRef, palette, lowPower, isDark, font }) {
  const m = useMaterials(palette);
  const scene = useThree((s) => s.scene);

  const tractor = useRef();
  const trailer = useRef();
  const cargo = useRef();
  const spreader = useRef();
  const cables = useRef([]);
  const wheels = useRef(new Set());
  const signs = useRef([]);
  const labels = useRef([]);
  const barrier = useRef();
  const depotSent = useRef();
  const depotIdle = useRef();
  const sun = useRef();
  const headlight = useRef();
  const smoothed = useRef(null);

  const headTarget = useMemo(() => new THREE.Object3D(), []);
  const v = useMemo(
    () => ({
      p: new THREE.Vector3(),
      t: new THREE.Vector3(),
      r: new THREE.Vector3(),
      kingpin: new THREE.Vector3(),
      rear: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      mid: new THREE.Vector3(),
      posA: new THREE.Vector3(),
      posB: new THREE.Vector3(),
      tgtA: new THREE.Vector3(),
      tgtB: new THREE.Vector3(),
      look: new THREE.Vector3(),
    }),
    []
  );

  useEffect(() => {
    scene.add(headTarget);
    return () => scene.remove(headTarget);
  }, [scene, headTarget]);

  /** Camera position and look-at point for a named shot. */
  /**
   * Camera position and look-at point for a named shot. `fit` (≥ 1) pulls the camera
   * back on narrow screens so the truck still fits across them; `room` pulls it back
   * on wide ones, where the chapter text takes the left third.
   */
  function shot(name, pos, target, time, fit, room) {
    switch (name) {
      case "establish":
        pos.set(CRANE_POSITION.x + 24 * fit + Math.sin(time * 0.15) * 1.5, 9.5, CRANE_POSITION.z + 30 * fit);
        target.set(CRANE_POSITION.x + 3, 4.5, CRANE_POSITION.z);
        break;
      case "loading":
        pos.set(CRANE_POSITION.x + 13 * fit * room, 6, CRANE_POSITION.z + 19 * fit * room);
        target.set(CRANE_POSITION.x - 1, 4.4, CRANE_POSITION.z);
        break;
      case "side":
        // Front three-quarter view, the classic truck shot.
        pos.copy(v.mid).addScaledVector(v.r, 21 * fit * room).addScaledVector(v.t, 9 * fit * room);
        pos.y = 4.6;
        target.copy(v.mid).addScaledVector(v.t, 2).setY(2.2);
        break;
      case "top":
        pos.copy(v.mid).add({ x: 0, y: 54 * Math.min(fit, 2), z: 11 * Math.min(fit, 2) });
        target.copy(v.mid);
        break;
      case "arrive":
        pos.copy(DEPOT_POSITION).addScaledVector(ROAD_END_DIR, -30 * fit * room).addScaledVector(ROAD_END_RIGHT, 20 * fit * room);
        pos.y = 10;
        target.copy(DEPOT_POSITION).addScaledVector(ROAD_END_DIR, -8);
        target.y = 3.5;
        break;
      case "aerial":
      default:
        pos.set(ROUTE_CENTER.x + 40, 230, ROUTE_CENTER.z + 175);
        target.copy(ROUTE_CENTER);
    }
  }

  useFrame((state, dt) => {
    const { camera, scene: world } = state;
    // Ease toward the scroll position: smooth, but never more than a moment behind.
    const goal = progressRef.current ?? 0;
    if (smoothed.current === null) smoothed.current = goal;
    smoothed.current += (goal - smoothed.current) * (1 - Math.exp(-Math.min(dt, 0.1) * 9));
    const p = smoothed.current;

    // --- truck along the road
    const front = frontDistance(truckAlongRoad(p));
    const center = front - TRACTOR_LENGTH / 2;
    roadAt(center, v.p);
    tangentAt(center, v.t);
    tractor.current.position.copy(v.p);
    tractor.current.rotation.y = headingOf(v.t);

    // The trailer hangs off the fifth wheel and follows the road behind it.
    v.kingpin.copy(v.p).addScaledVector(v.t, -(FIFTH_WHEEL_BEHIND_FRONT - TRACTOR_LENGTH / 2));
    roadAt(front - FIFTH_WHEEL_BEHIND_FRONT - TRAILER_REAR_AXLE_FROM_KINGPIN, v.rear);
    v.dir.copy(v.kingpin).sub(v.rear).setY(0).normalize();
    trailer.current.position.copy(v.kingpin).addScaledVector(v.dir, -KINGPIN_TO_TRAILER_CENTER);
    trailer.current.position.y = 0;
    trailer.current.rotation.y = headingOf(v.dir);

    for (const w of wheels.current) w.rotation.z = -front / 0.52;

    v.mid.copy(tractor.current.position).add(trailer.current.position).multiplyScalar(0.5);
    rightOf(v.t, v.r);

    // --- crane and container
    const crane = craneState(p);
    spreader.current.position.set(0, crane.spreaderY, 0);
    const cableBottom = crane.spreaderY + 0.16;
    for (const cable of cables.current) {
      if (!cable) continue;
      cable.position.y = (GIRDER_Y + cableBottom) / 2;
      cable.scale.y = Math.max(0.01, GIRDER_Y - cableBottom);
    }
    if (crane.containerOnTruck) {
      cargo.current.position.set(trailer.current.position.x, crane.containerY, trailer.current.position.z);
      cargo.current.rotation.y = trailer.current.rotation.y;
    } else {
      cargo.current.position.set(CRANE_POSITION.x, crane.containerY, CRANE_POSITION.z);
      cargo.current.rotation.y = 0;
    }

    // --- milestones
    GATES.forEach((gate, i) => {
      const lit = front >= gateDistance(gate) - 1;
      if (signs.current[i]) signs.current[i].material = lit ? m.signOn : m.signOff;
      if (labels.current[i]) labels.current[i].material.color.set(lit ? palette.brand : palette.labelOff);
    });
    if (barrier.current) barrier.current.rotation.x = -barrierLift(p) * 1.4;
    const sent = invoiceSent(p);
    if (depotSent.current) depotSent.current.visible = sent;
    if (depotIdle.current) depotIdle.current.visible = !sent;

    // --- camera
    const { width, height } = state.size;
    const narrow = width < 768;
    const fit = Math.min(3.5, Math.max(1, 1.6 / (width / height)));
    const room = narrow ? 1 : 1.45;
    const blend = cameraBlend(p);
    shot(blend.from, v.posA, v.tgtA, state.clock.elapsedTime, fit, room);
    shot(blend.to, v.posB, v.tgtB, state.clock.elapsedTime, fit, room);
    camera.position.lerpVectors(v.posA, v.posB, blend.t);
    v.look.lerpVectors(v.tgtA, v.tgtB, blend.t);
    camera.lookAt(v.look);

    // Keep the truck clear of the text: to the right of the chapter text on wide
    // screens, above the chapter card on narrow ones.
    const shift = framingShift(p, narrow);
    camera.setViewOffset(width, height, narrow ? 0 : -0.17 * width * shift, narrow ? 0.18 * height * shift : 0, width, height);

    // Fog follows the camera distance so close shots stay crisp and far ones fade out.
    if (world.fog) {
      const dist = camera.position.distanceTo(v.look);
      world.fog.near = dist * 1.1;
      world.fog.far = dist * 3.2 + 60;
    }

    // --- lights follow the truck so its shadow stays sharp
    if (sun.current) {
      sun.current.position.copy(v.mid).add(SUN_OFFSET);
      sun.current.target.position.copy(v.mid);
      sun.current.target.updateMatrixWorld();
    }
    if (headlight.current) {
      headlight.current.position.copy(v.p).addScaledVector(v.t, 3.3).setY(1.3);
      headTarget.position.copy(v.p).addScaledVector(v.t, 26).setY(0);
      headTarget.updateMatrixWorld();
    }
  });

  return (
    <>
      <color attach="background" args={[palette.bg]} />
      <fog attach="fog" args={[palette.bg, 60, 300]} />

      <hemisphereLight args={[isDark ? "#7d8bab" : "#ffffff", isDark ? "#101114" : "#d9ddd4", isDark ? 1.25 : 1.15]} />
      <directionalLight
        ref={sun}
        color={isDark ? "#ffb38a" : "#fff4e6"}
        intensity={isDark ? 2.4 : 2.6}
        castShadow={!lowPower}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-camera-near={10}
        shadow-camera-far={200}
        shadow-bias={-0.0004}
      />
      <spotLight ref={headlight} target={headTarget} color="#ffd9a0" intensity={isDark ? 160 : 0} distance={60} angle={0.42} penumbra={0.7} decay={1.6} />

      <Environment resolution={64} frames={1} environmentIntensity={isDark ? 0.5 : 0.8}>
        <Lightformer form="rect" intensity={2.5} color="#ffd2b0" position={[-6, 5, -8]} scale={[12, 4, 1]} />
        <Lightformer form="rect" intensity={1.5} color="#a9bbff" position={[7, 4, 6]} scale={[10, 3, 1]} />
        <Lightformer form="ring" intensity={1.2} color="#ffffff" position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={5} />
      </Environment>

      {/* ground */}
      <mesh rotation-x={-Math.PI / 2} position={[100, -0.01, -60]} receiveShadow>
        <planeGeometry args={[1400, 1400]} />
        <meshStandardMaterial color={palette.ground} roughness={1} />
      </mesh>
      <Grid
        position={[0, 0.005, 0]}
        infiniteGrid
        cellSize={4}
        sectionSize={20}
        cellThickness={0.6}
        sectionThickness={1}
        cellColor={palette.gridCell}
        sectionColor={palette.gridSection}
        fadeDistance={260}
        fadeStrength={1.4}
      />

      <Road m={m} />
      {!lowPower && <Lamps m={m} />}
      <ContainerStacks m={m} />
      <Crane m={m} spreaderRef={spreader} cableRefs={cables} />
      <Tractor ref={tractor} m={m} spinRefs={wheels} />
      <Trailer ref={trailer} m={m} spinRefs={wheels} />
      <Container ref={cargo} m={m} />
      {GATES.map((gate, i) => (
        <Gate
          key={gate.id}
          m={m}
          gate={gate}
          font={font}
          offColor={palette.labelOff}
          signRef={(el) => {
            signs.current[i] = el;
          }}
          groundRef={(el) => {
            labels.current[i] = el;
          }}
          barrierRef={gate.barrier ? barrier : undefined}
        />
      ))}
      <Depot m={m} sentRef={depotSent} idleRef={depotIdle} font={font} />
    </>
  );
}

/**
 * The 3D canvas for the truck story. `progressRef.current` (0–1) drives everything;
 * `active` pauses rendering entirely while the story is off screen.
 */
export default function StoryCanvas({ progressRef, isDark, lowPower, active }) {
  const [font, setFont] = useState(null);

  // Draw sign text with the site's display font, once it has loaded.
  useEffect(() => {
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (cancelled) return;
      const family = getComputedStyle(document.body).getPropertyValue("--font-space-grotesk").trim();
      setFont(family || "sans-serif");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const palette = isDark ? PALETTES.dark : PALETTES.light;
  if (!font) return null;

  return (
    <Canvas
      shadows={!lowPower}
      dpr={lowPower ? [1, 1.5] : [1, 1.75]}
      frameloop={active ? "always" : "never"}
      camera={{ fov: 38, near: 0.5, far: 1600, position: [30, 10, 30] }}
      gl={{ antialias: !lowPower, powerPreference: "high-performance" }}
      aria-hidden="true"
    >
      <Scene progressRef={progressRef} palette={palette} lowPower={lowPower} isDark={isDark} font={font} />
    </Canvas>
  );
}
