"use client";

import { forwardRef, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import {
  CRANE_POSITION,
  DEPOT_HEADING,
  DEPOT_POSITION,
  ROAD_LENGTH,
  ROAD_WIDTH,
  gateDistance,
  headingOf,
  rightOf,
  road,
  roadAt,
  tangentAt,
} from "./world";

/*
 * Every model is built from simple shapes, in metres, pointing along +x
 * (front of a vehicle at +x), with y up.
 */

// ------------------------------------------------------------------ materials

export function useMaterials(palette) {
  const materials = useMemo(
    () => ({
      cab: new THREE.MeshStandardMaterial({ color: palette.cab, metalness: 0.55, roughness: 0.32 }),
      cabTrim: new THREE.MeshStandardMaterial({ color: "#2a2e35", metalness: 0.4, roughness: 0.5 }),
      glass: new THREE.MeshStandardMaterial({ color: "#0b1016", metalness: 0.9, roughness: 0.08 }),
      chrome: new THREE.MeshStandardMaterial({ color: "#c9ced6", metalness: 1, roughness: 0.22 }),
      chassis: new THREE.MeshStandardMaterial({ color: "#16181c", metalness: 0.3, roughness: 0.7 }),
      tyre: new THREE.MeshStandardMaterial({ color: "#0d0e10", roughness: 0.92 }),
      rim: new THREE.MeshStandardMaterial({ color: "#8a9099", metalness: 0.8, roughness: 0.35 }),
      headlight: new THREE.MeshStandardMaterial({ color: "#fff6e0", emissive: "#ffd9a0", emissiveIntensity: 3 }),
      tailLight: new THREE.MeshStandardMaterial({ color: "#5a0a0a", emissive: "#ff2a2a", emissiveIntensity: 2 }),
      amber: new THREE.MeshStandardMaterial({ color: "#5a3200", emissive: "#ff9a1f", emissiveIntensity: 2 }),
      container: new THREE.MeshStandardMaterial({ color: palette.container, metalness: 0.35, roughness: 0.55 }),
      containerDark: new THREE.MeshStandardMaterial({ color: palette.containerDark, metalness: 0.35, roughness: 0.6 }),
      steel: new THREE.MeshStandardMaterial({ color: palette.steel, metalness: 0.5, roughness: 0.5 }),
      crane: new THREE.MeshStandardMaterial({ color: palette.crane, metalness: 0.4, roughness: 0.45 }),
      cable: new THREE.MeshStandardMaterial({ color: "#1c1f24", metalness: 0.6, roughness: 0.4 }),
      road: new THREE.MeshStandardMaterial({ color: palette.road, roughness: 0.95 }),
      roadEdge: new THREE.MeshStandardMaterial({ color: palette.marking, roughness: 0.8 }),
      marking: new THREE.MeshStandardMaterial({ color: palette.marking, roughness: 0.8, emissive: palette.marking, emissiveIntensity: 0.15 }),
      building: new THREE.MeshStandardMaterial({ color: palette.building, metalness: 0.2, roughness: 0.75 }),
      buildingTrim: new THREE.MeshStandardMaterial({ color: palette.buildingTrim, metalness: 0.3, roughness: 0.6 }),
      dark: new THREE.MeshStandardMaterial({ color: "#060708", roughness: 1 }),
      lamp: new THREE.MeshStandardMaterial({ color: "#fff1d6", emissive: "#ffcf8a", emissiveIntensity: 2.5 }),
      signOff: new THREE.MeshStandardMaterial({ color: palette.signOff, metalness: 0.3, roughness: 0.6 }),
      signOn: new THREE.MeshStandardMaterial({ color: palette.brand, emissive: palette.brand, emissiveIntensity: 1.4 }),
      barrier: new THREE.MeshStandardMaterial({ color: "#d63a2f", emissive: "#d63a2f", emissiveIntensity: 0.4, roughness: 0.5 }),
    }),
    [palette]
  );
  // Free the old set on the GPU when the theme changes or the scene unmounts.
  useEffect(() => () => Object.values(materials).forEach((mat) => mat.dispose()), [materials]);
  return materials;
}

// ------------------------------------------------------------------ helpers

function Wheel({ m, radius = 0.52, width = 0.36, dual = false, side = 1 }) {
  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh castShadow material={m.tyre}>
        <cylinderGeometry args={[radius, radius, width * (dual ? 1.9 : 1), 28]} />
      </mesh>
      <mesh material={m.rim} position={[0, side * (width * (dual ? 0.96 : 0.51)), 0]}>
        <cylinderGeometry args={[radius * 0.58, radius * 0.58, 0.02, 20]} />
      </mesh>
    </group>
  );
}

/** A pair of wheels on one axle. `spin` is a ref array the scene rotates. */
function Axle({ m, x, track = 2.05, radius, dual, spinRefs }) {
  return (
    <group position={[x, radius ?? 0.52, 0]}>
      {[1, -1].map((side) => (
        <group key={side} position={[0, 0, (side * track) / 2]} ref={(el) => {
            if (el) spinRefs.current.add(el);
          }}>
          <Wheel m={m} radius={radius} dual={dual} side={side} />
        </group>
      ))}
    </group>
  );
}

/** Canvas texture with text, for signs and the container logo. */
export function useTextTexture(lines, { width = 1024, height = 256, color = "#ffffff", background = null, font = "600 120px sans-serif", logo = false } = {}) {
  return useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = font;
    const textLines = Array.isArray(lines) ? lines : [lines];
    let x = width / 2;
    if (logo) {
      // OneFlow mark: three nodes joined by a flowing line.
      const s = height * 0.5;
      const ox = width / 2 - ctx.measureText(textLines[0]).width / 2 - s * 0.75;
      const oy = height / 2;
      ctx.lineWidth = s * 0.11;
      ctx.strokeStyle = color;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ox - s * 0.42, oy + s * 0.22);
      ctx.bezierCurveTo(ox - s * 0.18, oy + s * 0.22, ox - s * 0.18, oy - s * 0.32, ox, oy - s * 0.32);
      ctx.bezierCurveTo(ox + s * 0.18, oy - s * 0.32, ox + s * 0.18, oy + s * 0.22, ox + s * 0.42, oy + s * 0.22);
      ctx.stroke();
      for (const [dx, dy] of [[-0.42, 0.22], [0, -0.32], [0.42, 0.22]]) {
        ctx.beginPath();
        ctx.arc(ox + dx * s, oy + dy * s, s * 0.13, 0, Math.PI * 2);
        ctx.fill();
      }
      x = width / 2 + s * 0.35;
    }
    const lh = height / (textLines.length + 0.4);
    textLines.forEach((line, i) => ctx.fillText(line, x, height / 2 + (i - (textLines.length - 1) / 2) * lh));
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, [lines, width, height, color, background, font, logo]);
}

// ------------------------------------------------------------------ vehicles

/** Cab-over tractor unit, 6.4 m long. Origin at the middle of its length. */
export const Tractor = forwardRef(function Tractor({ m, spinRefs }, ref) {
  return (
    <group ref={ref}>
      {/* chassis rails */}
      <mesh castShadow material={m.chassis} position={[-0.2, 0.95, 0]}>
        <boxGeometry args={[6.2, 0.32, 1.0]} />
      </mesh>
      {/* cab */}
      <RoundedBox castShadow args={[2.25, 2.55, 2.46]} radius={0.16} smoothness={3} material={m.cab} position={[1.95, 2.55, 0]} />
      {/* roof deflector */}
      <mesh castShadow material={m.cab} position={[1.75, 4.05, 0]} rotation={[0, 0, -0.18]}>
        <boxGeometry args={[1.7, 0.5, 2.3]} />
      </mesh>
      {/* windscreen and side windows */}
      <mesh material={m.glass} position={[3.08, 3.0, 0]}>
        <boxGeometry args={[0.06, 1.0, 2.2]} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} material={m.glass} position={[2.35, 3.05, s * 1.235]}>
          <boxGeometry args={[1.05, 0.85, 0.04]} />
        </mesh>
      ))}
      {/* grille, bumper, steps */}
      <mesh material={m.cabTrim} position={[3.09, 1.95, 0]}>
        <boxGeometry args={[0.05, 0.75, 1.9]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} material={m.chrome} position={[3.12, 1.68 + i * 0.18, 0]}>
          <boxGeometry args={[0.02, 0.04, 1.7]} />
        </mesh>
      ))}
      <mesh castShadow material={m.cabTrim} position={[3.05, 1.05, 0]}>
        <boxGeometry args={[0.34, 0.42, 2.48]} />
      </mesh>
      {/* headlights and roof marker lights */}
      {[1, -1].map((s) => (
        <mesh key={s} material={m.headlight} position={[3.2, 1.2, s * 0.92]}>
          <boxGeometry args={[0.06, 0.16, 0.42]} />
        </mesh>
      ))}
      {[-0.7, -0.35, 0, 0.35, 0.7].map((z) => (
        <mesh key={z} material={m.amber} position={[2.55, 4.33, z]}>
          <boxGeometry args={[0.12, 0.06, 0.14]} />
        </mesh>
      ))}
      {/* mirrors */}
      {[1, -1].map((s) => (
        <group key={s} position={[3.1, 3.1, s * 1.42]}>
          <mesh material={m.cabTrim} rotation={[0, 0, 0]}>
            <boxGeometry args={[0.12, 0.55, 0.12]} />
          </mesh>
        </group>
      ))}
      {/* fuel tanks */}
      {[1, -1].map((s) => (
        <mesh key={s} castShadow material={m.chrome} position={[-0.2, 1.0, s * 0.95]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.32, 0.32, 1.3, 20]} />
        </mesh>
      ))}
      {/* fifth wheel */}
      <mesh material={m.chassis} position={[-1.6, 1.25, 0]}>
        <cylinderGeometry args={[0.7, 0.7, 0.12, 24]} />
      </mesh>
      {/* exhaust stack */}
      <mesh castShadow material={m.chrome} position={[0.7, 3.4, -1.1]}>
        <cylinderGeometry args={[0.09, 0.09, 1.6, 12]} />
      </mesh>
      <Axle m={m} x={2.1} spinRefs={spinRefs} />
      <Axle m={m} x={-1.4} dual spinRefs={spinRefs} />
      <Axle m={m} x={-2.75} dual spinRefs={spinRefs} />
    </group>
  );
});

/** Skeletal container trailer, 12.6 m. Origin at the middle of its length. */
export const Trailer = forwardRef(function Trailer({ m, spinRefs }, ref) {
  const crossMembers = useMemo(() => Array.from({ length: 11 }, (_, i) => -5.8 + i * 1.16), []);
  return (
    <group ref={ref}>
      {[0.55, -0.55].map((z) => (
        <mesh key={z} castShadow material={m.chassis} position={[0, 1.42, z]}>
          <boxGeometry args={[12.6, 0.32, 0.22]} />
        </mesh>
      ))}
      {crossMembers.map((x) => (
        <mesh key={x} material={m.chassis} position={[x, 1.5, 0]}>
          <boxGeometry args={[0.16, 0.14, 2.44]} />
        </mesh>
      ))}
      {/* landing legs */}
      {[0.9, -0.9].map((z) => (
        <mesh key={z} material={m.steel} position={[3.6, 0.72, z]}>
          <boxGeometry args={[0.14, 1.3, 0.14]} />
        </mesh>
      ))}
      {/* rear bumper and lights */}
      <mesh material={m.chassis} position={[-6.25, 0.85, 0]}>
        <boxGeometry args={[0.12, 0.2, 2.4]} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} material={m.tailLight} position={[-6.32, 1.05, s * 0.95]}>
          <boxGeometry args={[0.04, 0.16, 0.36]} />
        </mesh>
      ))}
      <Axle m={m} x={-3.1} dual spinRefs={spinRefs} />
      <Axle m={m} x={-4.45} dual spinRefs={spinRefs} />
      <Axle m={m} x={-5.8} dual spinRefs={spinRefs} />
    </group>
  );
});

/** 40-foot container with ribbed sides, door end and the OneFlow logo. Origin at its centre. */
export const Container = forwardRef(function Container({ m, color = "container", logo = true }, ref) {
  const ribs = useRef();
  const ribCount = 42;
  const logoTexture = useTextTexture("OneFlow", { width: 1024, height: 256, font: "700 150px sans-serif", logo: true });

  useLayoutEffect(() => {
    if (!ribs.current) return;
    const dummy = new THREE.Object3D();
    let i = 0;
    for (const side of [1, -1]) {
      for (let k = 0; k < ribCount; k++) {
        dummy.position.set(-5.85 + (k * 11.7) / (ribCount - 1), 0, side * 1.235);
        dummy.updateMatrix();
        ribs.current.setMatrixAt(i++, dummy.matrix);
      }
    }
    ribs.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group ref={ref}>
      <mesh castShadow receiveShadow material={m[color]}>
        <boxGeometry args={[12.19, 2.59, 2.44]} />
      </mesh>
      <instancedMesh ref={ribs} args={[undefined, undefined, ribCount * 2]} material={m[color]} castShadow>
        <boxGeometry args={[0.1, 2.36, 0.06]} />
      </instancedMesh>
      {/* corner posts and top/bottom rails */}
      {[1, -1].map((x) =>
        [1, -1].map((z) => (
          <mesh key={`${x}${z}`} material={m.containerDark} position={[x * 6.04, 0, z * 1.17]}>
            <boxGeometry args={[0.14, 2.62, 0.14]} />
          </mesh>
        ))
      )}
      {[1.24, -1.24].map((y) =>
        [1, -1].map((z) => (
          <mesh key={`${y}${z}`} material={m.containerDark} position={[0, y, z * 1.18]}>
            <boxGeometry args={[12.19, 0.12, 0.12]} />
          </mesh>
        ))
      )}
      {/* door locking bars at the rear */}
      {[-0.85, -0.35, 0.35, 0.85].map((z) => (
        <mesh key={z} material={m.chrome} position={[-6.12, 0, z]}>
          <boxGeometry args={[0.05, 2.3, 0.05]} />
        </mesh>
      ))}
      {logo && logoTexture &&
        [1, -1].map((side) => (
          <mesh key={side} position={[0.4, 0.1, side * 1.29]} rotation={[0, side === 1 ? 0 : Math.PI, 0]}>
            <planeGeometry args={[6.4, 1.6]} />
            <meshBasicMaterial map={logoTexture} transparent toneMapped={false} />
          </mesh>
        ))}
    </group>
  );
});

// ------------------------------------------------------------------ yard

/** Gantry crane over the waiting truck. `spreaderRef` and `cableRefs` are moved by the scene. */
export function Crane({ m, spreaderRef, cableRefs }) {
  const legZ = 8;
  const height = 13;
  return (
    <group position={CRANE_POSITION.toArray()}>
      {[1, -1].map((s) => (
        <group key={s} position={[0, 0, s * legZ]}>
          {[-5.5, 5.5].map((x) => (
            <mesh key={x} castShadow material={m.crane} position={[x, height / 2, 0]}>
              <boxGeometry args={[0.7, height, 0.7]} />
            </mesh>
          ))}
          <mesh castShadow material={m.crane} position={[0, height - 0.4, 0]}>
            <boxGeometry args={[12, 0.8, 0.8]} />
          </mesh>
          <mesh material={m.crane} position={[0, 0.5, 0]}>
            <boxGeometry args={[12.6, 1, 1.1]} />
          </mesh>
        </group>
      ))}
      {/* girders spanning the road */}
      {[-4.6, 4.6].map((x) => (
        <mesh key={x} castShadow material={m.crane} position={[x, height + 0.5, 0]}>
          <boxGeometry args={[0.8, 1.2, legZ * 2 + 1]} />
        </mesh>
      ))}
      {/* trolley */}
      <mesh castShadow material={m.steel} position={[0, height + 0.4, 0]}>
        <boxGeometry args={[10, 0.9, 3]} />
      </mesh>
      {/* spreader (moved by the scene) */}
      <group ref={spreaderRef}>
        <mesh castShadow material={m.amber}>
          <boxGeometry args={[12.1, 0.32, 2.5]} />
        </mesh>
      </group>
      {[-4.6, 4.6].map((x, i) =>
        [-0.9, 0.9].map((z, j) => (
          <mesh key={`${i}${j}`} ref={(el) => {
            cableRefs.current[i * 2 + j] = el;
          }} material={m.cable} position={[x, height, z]}>
            <cylinderGeometry args={[0.04, 0.04, 1, 6]} />
          </mesh>
        ))
      )}
    </group>
  );
}

/** Stacks of containers behind the waiting truck. */
export function ContainerStacks({ m }) {
  const stacks = [
    [-30, -16, 2, "containerDark"],
    [-16, -16, 3, "steel"],
    [-2, -16, 2, "container"],
    [12, -17, 1, "steel"],
    [-44, -15, 3, "containerDark"],
  ];
  return stacks.flatMap(([x, z, levels, color]) =>
    Array.from({ length: levels }, (_, i) => (
      <Container key={`${x}${z}${i}`} m={m} color={color} logo={i === levels - 1 && color === "container"} ref={(el) => {
        if (el) el.position.set(x, 1.3 + i * 2.62, z);
      }} />
    ))
  );
}

// ------------------------------------------------------------------ road

/** The road ribbon, its edge lines and dashed centre line. */
export function Road({ m }) {
  const { surface, edges } = useMemo(() => {
    const steps = 480;
    const half = ROAD_WIDTH / 2;
    const pos = [];
    const edgePos = [];
    const idx = [];
    const edgeIdx = [];
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const d = (i / steps) * ROAD_LENGTH;
      roadAt(d, p);
      tangentAt(d, t);
      rightOf(t, r);
      pos.push(p.x - r.x * half, 0.02, p.z - r.z * half, p.x + r.x * half, 0.02, p.z + r.z * half);
      for (const side of [-1, 1]) {
        const o = side * (half - 0.35);
        edgePos.push(p.x + r.x * (o - 0.08), 0.035, p.z + r.z * (o - 0.08), p.x + r.x * (o + 0.08), 0.035, p.z + r.z * (o + 0.08));
      }
      if (i < steps) {
        const a = i * 2;
        // Counter-clockwise seen from above, so the faces point up.
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        const e = i * 4;
        edgeIdx.push(e, e + 1, e + 4, e + 1, e + 5, e + 4, e + 2, e + 3, e + 6, e + 3, e + 7, e + 6);
      }
    }
    const surface = new THREE.BufferGeometry();
    surface.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    surface.setIndex(idx);
    surface.computeVertexNormals();
    const edges = new THREE.BufferGeometry();
    edges.setAttribute("position", new THREE.Float32BufferAttribute(edgePos, 3));
    edges.setIndex(edgeIdx);
    edges.computeVertexNormals();
    return { surface, edges };
  }, []);

  const dashes = useRef();
  const dashCount = Math.floor(ROAD_LENGTH / 7);
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const t = new THREE.Vector3();
    for (let i = 0; i < dashCount; i++) {
      const d = i * 7 + 2;
      roadAt(d, dummy.position);
      dummy.position.y = 0.04;
      tangentAt(d, t);
      dummy.rotation.set(0, headingOf(t), 0);
      dummy.updateMatrix();
      dashes.current.setMatrixAt(i, dummy.matrix);
    }
    dashes.current.instanceMatrix.needsUpdate = true;
  }, [dashCount]);

  return (
    <group>
      <mesh geometry={surface} material={m.road} receiveShadow />
      <mesh geometry={edges} material={m.roadEdge} />
      <instancedMesh ref={dashes} args={[undefined, undefined, dashCount]} material={m.marking}>
        <boxGeometry args={[3, 0.02, 0.18]} />
      </instancedMesh>
    </group>
  );
}

/** Street lamps along the far side of the road. */
export function Lamps({ m }) {
  const posts = useRef();
  const bulbs = useRef();
  const spacing = 26;
  const count = Math.floor(ROAD_LENGTH / spacing);
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const d = 10 + i * spacing;
      roadAt(d, p);
      rightOf(tangentAt(d, t), r);
      const base = p.clone().addScaledVector(r, -(ROAD_WIDTH / 2 + 1.6));
      dummy.position.set(base.x, 3.5, base.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      posts.current.setMatrixAt(i, dummy.matrix);
      dummy.position.set(base.x + r.x * 1.2, 7, base.z + r.z * 1.2);
      dummy.updateMatrix();
      bulbs.current.setMatrixAt(i, dummy.matrix);
    }
    posts.current.instanceMatrix.needsUpdate = true;
    bulbs.current.instanceMatrix.needsUpdate = true;
  }, [count]);
  return (
    <group>
      <instancedMesh ref={posts} args={[undefined, undefined, count]} material={m.steel} castShadow>
        <boxGeometry args={[0.18, 7, 0.18]} />
      </instancedMesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, count]} material={m.lamp}>
        <boxGeometry args={[0.9, 0.14, 0.4]} />
      </instancedMesh>
    </group>
  );
}

// ------------------------------------------------------------------ milestones & depot

/**
 * A gate over the road with a status sign. The scene lights `signRef` when the
 * truck passes and lifts `barrierRef` (Blocked gate only).
 */
export function Gate({ m, gate, signRef, barrierRef, groundRef, font, offColor = "#6b7280" }) {
  const { position, heading } = useMemo(() => {
    const d = gateDistance(gate);
    const t = tangentAt(d);
    return { position: roadAt(d).clone(), heading: headingOf(t) };
  }, [gate]);
  const label = useTextTexture(gate.label, { width: 1024, height: 160, font: `600 92px ${font}` });
  const half = ROAD_WIDTH / 2 + 0.9;
  return (
    <group position={position.toArray()} rotation={[0, heading, 0]}>
      {[1, -1].map((s) => (
        <mesh key={s} castShadow material={m.steel} position={[0, 3.6, s * half]}>
          <boxGeometry args={[0.45, 7.2, 0.45]} />
        </mesh>
      ))}
      <mesh castShadow material={m.steel} position={[0, 7.2, 0]}>
        <boxGeometry args={[0.5, 0.5, half * 2 + 0.6]} />
      </mesh>
      {/* sign panel: its material is swapped for a lit one when the truck passes */}
      <mesh ref={signRef} position={[0.05, 6.1, 0]} material={m.signOff}>
        <boxGeometry args={[0.3, 1.5, 7.4]} />
      </mesh>
      {label &&
        [1, -1].map((s) => (
          <mesh key={s} position={[s * 0.21, 6.1, 0]} rotation={[0, s * Math.PI / 2, 0]}>
            <planeGeometry args={[7.2, 1.12]} />
            <meshBasicMaterial map={label} transparent toneMapped={false} />
          </mesh>
        ))}
      {/* painted label beside the road, readable from the overhead camera */}
      <mesh ref={groundRef} position={[0, 0.06, ROAD_WIDTH / 2 + 6]} rotation={[-Math.PI / 2, -heading, 0, "YXZ"]}>
        <planeGeometry args={[13, 2.03]} />
        <meshBasicMaterial map={label} transparent toneMapped={false} color={offColor} />
      </mesh>
      {gate.barrier && (
        <group ref={barrierRef} position={[0.6, 1.25, -half + 0.2]}>
          {/* pivots at the left post; the arm extends across the road */}
          <mesh castShadow position={[0, 0, half - 0.2]} material={m.barrier}>
            <boxGeometry args={[0.25, 0.25, half * 2 - 0.6]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Depot building where the truck delivers and the invoice goes out. */
export function Depot({ m, sentRef, idleRef, font }) {
  const idle = useTextTexture("DEPOT", { width: 1024, height: 220, font: `600 130px ${font}` });
  const sent = useTextTexture("INVOICE SENT ✓", { width: 1024, height: 220, font: `700 110px ${font}`, color: "#ffffff" });
  return (
    <group position={DEPOT_POSITION.toArray()} rotation={[0, DEPOT_HEADING, 0]}>
      {/* building sits past the end of the road; its door faces the truck (-x) */}
      <mesh castShadow receiveShadow material={m.building} position={[12, 5, 0]}>
        <boxGeometry args={[22, 10, 26]} />
      </mesh>
      <mesh material={m.buildingTrim} position={[12, 10.3, 0]}>
        <boxGeometry args={[22.6, 0.6, 26.6]} />
      </mesh>
      <mesh material={m.dark} position={[0.98, 3.4, 0]}>
        <boxGeometry args={[0.05, 6, 8]} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} material={m.amber} position={[0.9, 6.7, s * 4.3]}>
          <boxGeometry args={[0.1, 0.2, 0.5]} />
        </mesh>
      ))}
      <group position={[0.9, 8.3, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh ref={idleRef}>
          <planeGeometry args={[10, 2.15]} />
          <meshBasicMaterial map={idle} transparent toneMapped={false} />
        </mesh>
        <mesh ref={sentRef} visible={false}>
          <planeGeometry args={[10, 2.15]} />
          <meshBasicMaterial map={sent} transparent toneMapped={false} color="#ff8a4d" />
        </mesh>
      </group>
    </group>
  );
}

export { road };
