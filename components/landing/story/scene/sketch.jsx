"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

/*
 * A small kit for drawing models the way a draughtsman would: flat faces, each side a
 * fixed tone, with an ink line on every edge. A model is a function that adds shapes to
 * a sketch; the sketch is merged into one mesh and one set of lines, so even a detailed
 * truck costs a couple of draw calls.
 */

// ------------------------------------------------------------------ materials

const FACE_VERTEX = /* glsl */ `
  varying vec3 vTone;
  varying vec3 vWorldNormal;
  void main() {
    vTone = color;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// No lights: a face's tone only depends on which way it points in the world.
const FACE_FRAGMENT = /* glsl */ `
  uniform float uFront;
  uniform float uEnd;
  varying vec3 vTone;
  varying vec3 vWorldNormal;
  void main() {
    vec3 n = normalize(vWorldNormal);
    float ends = abs(n.x) / (abs(n.x) + abs(n.z) + 0.0001);
    float side = mix(uFront, uEnd, smoothstep(0.0, 1.0, ends));
    float tone = mix(side, 1.0, smoothstep(0.0, 1.0, max(n.y, 0.0)));
    gl_FragColor = vec4(vTone * tone, 1.0);
    #include <colorspace_fragment>
  }
`;

/** The scene's pens and fills for a palette. Line widths are in CSS pixels. */
export function useSketchMaterials(palette) {
  const materials = useMemo(() => {
    const pen = (color, linewidth, extra) => new LineMaterial({ color, linewidth, transparent: true, ...extra });
    return {
      face: new THREE.ShaderMaterial({
        vertexShader: FACE_VERTEX,
        fragmentShader: FACE_FRAGMENT,
        vertexColors: true,
        side: THREE.DoubleSide,
        uniforms: { uFront: { value: palette.toneFront }, uEnd: { value: palette.toneEnd } },
        // Push faces back a touch so the ink lines on their edges always win.
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 2,
      }),
      ink: pen(palette.ink, 1.15),
      fine: pen(palette.ink, 0.8, { opacity: 0.55 }),
      ghost: pen(palette.ghost, 1),
      ahead: pen(palette.ink, 1.1, { opacity: 0.6 }),
      signal: pen(palette.signal, 1.3),
      route: pen(palette.signal, 2.6),
    };
  }, [palette]);
  // Free the old set on the GPU when the theme changes or the scene unmounts.
  useEffect(() => () => Object.values(materials).forEach((mat) => mat.dispose()), [materials]);
  return materials;
}

// ------------------------------------------------------------------ the sketch

const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();
const ONE = new THREE.Vector3(1, 1, 1);

/** Collects shapes (metres, y up, vehicles facing +x) and merges them. */
export class Sketch {
  positions = [];
  normals = [];
  colors = [];
  ink = [];
  fine = [];

  #add(geometry, color, at, rot, { edges = true, threshold = 24 } = {}) {
    matrix.compose(new THREE.Vector3(...at), quaternion.setFromEuler(euler.set(...(rot ?? [0, 0, 0]))), ONE);
    geometry.applyMatrix4(matrix);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const c = new THREE.Color(color);
    const { position, normal } = flat.attributes;
    for (let i = 0; i < position.count; i++) {
      this.positions.push(position.getX(i), position.getY(i), position.getZ(i));
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.colors.push(c.r, c.g, c.b);
    }
    if (edges) {
      const outline = new THREE.EdgesGeometry(geometry, threshold);
      this.ink.push(...outline.attributes.position.array);
      outline.dispose();
    }
    if (flat !== geometry) flat.dispose();
    geometry.dispose();
    return this;
  }

  box(color, [w, h, d], at, opts = {}) {
    return this.#add(new THREE.BoxGeometry(w, h, d), color, at, opts.rot, opts);
  }

  /** Round bar along "x", "y" or "z". Only its end circles are inked. */
  rod(color, radius, length, axis, at, opts = {}) {
    const rot = axis === "x" ? [0, 0, Math.PI / 2] : axis === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0];
    return this.#add(new THREE.CylinderGeometry(radius, radius, length, opts.segments ?? 32), color, at, rot, opts);
  }

  /** A side profile ([x, y] points) extruded across z, centred on z. */
  profile(color, points, depth, at = [0, 0, 0], opts = {}) {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geometry.translate(0, 0, -depth / 2);
    return this.#add(geometry, color, at, opts.rot, opts);
  }

  /** Flat polygon from corner points in order (convex). Drawn on top of what's behind it. */
  panel(color, corners) {
    const v = corners.map((p) => new THREE.Vector3(...p));
    const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0])).normalize();
    const c = new THREE.Color(color);
    for (let i = 1; i < v.length - 1; i++) {
      for (const p of [v[0], v[i], v[i + 1]]) {
        this.positions.push(p.x, p.y, p.z);
        this.normals.push(n.x, n.y, n.z);
        this.colors.push(c.r, c.g, c.b);
      }
    }
    return this.path([...corners, corners[0]]);
  }

  /** Ink line through points; `fine` for secondary detail that fades out when zoomed away. */
  path(points, { fine = false } = {}) {
    const target = fine ? this.fine : this.ink;
    for (let i = 0; i < points.length - 1; i++) target.push(...points[i], ...points[i + 1]);
    return this;
  }

  line(a, b, opts) {
    return this.path([a, b], opts);
  }
}

/** Thick lines from a flat list of segment end points. */
export function makeLines(points, material) {
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(points);
  const lines = new LineSegments2(geometry, material);
  lines.raycast = () => {};
  return lines;
}

/** Lines built once from `build()` (a flat array of end points), as a scene object. */
export function Lines({ build, material, objectRef, ...props }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- geometry is fixed; the material is assigned below
  const lines = useMemo(() => makeLines(build(), material), []);
  useEffect(() => () => lines.geometry.dispose(), [lines]);
  return <primitive ref={objectRef} object={lines} material={material} {...props} />;
}

/** One model: `draw(sketch, palette)` adds its shapes. Children move with it. */
export function Model({ draw, m, palette, groupRef, children, ...props }) {
  const { faces, ink, fine } = useMemo(() => {
    const sketch = new Sketch();
    draw(sketch, palette);
    const faces = new THREE.BufferGeometry();
    faces.setAttribute("position", new THREE.Float32BufferAttribute(sketch.positions, 3));
    faces.setAttribute("normal", new THREE.Float32BufferAttribute(sketch.normals, 3));
    faces.setAttribute("color", new THREE.Float32BufferAttribute(sketch.colors, 3));
    return {
      faces,
      ink: sketch.ink.length ? makeLines(sketch.ink, m.ink) : null,
      fine: sketch.fine.length ? makeLines(sketch.fine, m.fine) : null,
    };
  }, [draw, m, palette]);

  useEffect(
    () => () => {
      faces.dispose();
      ink?.geometry.dispose();
      fine?.geometry.dispose();
    },
    [faces, ink, fine]
  );

  return (
    <group ref={groupRef} {...props}>
      <mesh geometry={faces} material={m.face} />
      {ink && <primitive object={ink} />}
      {fine && <primitive object={fine} />}
      {children}
    </group>
  );
}
