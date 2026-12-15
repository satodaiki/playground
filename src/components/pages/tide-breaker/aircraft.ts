import * as THREE from 'three';
import type { Kind } from './flight';

type Point = [number, number, number];
type Section = [z: number, x: number, y: number, rx: number, ry: number];
type Edge = [x: number, y: number, leading: number, trailing: number, thickness: number];

export const exhausts: Point[] = [[-0.68, 0, 1.87], [0.68, 0, 1.87]];

// 断面をつないで面を張る。左右のパーツも同じ頂点バッファにまとめる。
class Facets {
  private positions: number[] = [];
  private colors: number[] = [];
  private tint = new THREE.Color();
  side = 1;

  panel(color: number, ...points: Point[]) {
    const { r, g, b } = this.tint.setHex(color);
    for (let i = 2; i < points.length; i++) {
      for (const [x, y, z] of [points[0], points[i - 1], points[i]]) {
        this.positions.push(x * this.side, y, z);
        this.colors.push(r, g, b);
      }
    }
  }

  private join(color: number, rings: Point[][]) {
    this.panel(color, ...rings[0]);
    for (let i = 1; i < rings.length; i++) {
      const from = rings[i - 1], to = rings[i];
      for (let j = 0; j < to.length; j++) {
        const next = (j + 1) % to.length;
        this.panel(color, from[j], from[next], to[next], to[j]);
      }
    }
    this.panel(color, ...rings[rings.length - 1]);
  }

  shell(color: number, ...sections: Section[]) {
    this.join(color, sections.map(([z, x, y, rx, ry]) =>
      Array.from({ length: 8 }, (_, i): Point => {
        const a = (i + 0.5) * Math.PI / 4;
        return [x + rx * Math.cos(a), y + ry * Math.sin(a), z];
      }),
    ));
  }

  private foil(color: number, vertical: boolean, edges: Edge[]) {
    this.join(color, edges.map(([x, y, front, back, t]) => {
      const dx = vertical ? t : 0, dy = vertical ? 0 : t;
      return [
        [x, y, front], [x + dx, y + dy, front + t], [x + dx, y + dy, back - t],
        [x, y, back], [x - dx, y - dy, back - t], [x - dx, y - dy, front + t],
      ];
    }));
  }

  wing(color: number, ...edges: Edge[]) {
    this.foil(color, false, edges);
  }

  fin(color: number, ...edges: Edge[]) {
    this.foil(color, true, edges);
  }

  mesh(lit: boolean) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    const options = { vertexColors: true, side: THREE.DoubleSide };
    if (!lit) return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial(options));
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, new THREE.MeshPhongMaterial({
      ...options, flatShading: true, shininess: 24, specular: 0x353f58,
    }));
  }
}

const white = 0xf8fdff, alloy = 0x9aacbf, navy = 0x112037, dark = 0x050e20;
const red = 0xff4013, amber = 0xff8b18, aqua = 0x36ecff;

function racer(hull: Facets, lights: Facets) {
  hull.shell(navy, [-2.87, 0, -0.04, 0.12, 0.09], [-0.45, 0, -0.03, 0.68, 0.46],
    [0.82, 0, -0.04, 0.61, 0.38], [1.62, 0, 0, 0.2, 0.15]);
  hull.shell(white, [-2.84, 0, 0.02, 0.13, 0.13], [-0.7, 0, 0.05, 0.58, 0.41],
    [0.65, 0, 0.08, 0.5, 0.38], [1.95, 0, 0.08, 0.12, 0.09]);
  hull.shell(red, [-3.23, 0, 0, 0.012, 0.02], [-2.64, 0, 0.02, 0.18, 0.17]);
  // 風防と背面の稜線
  hull.shell(dark, [-2.09, 0, 0.26, 0.05, 0.02], [-0.66, 0, 0.39, 0.42, 0.36],
    [0.18, 0, 0.39, 0.33, 0.22], [0.79, 0, 0.32, 0.12, 0.07]);
  hull.shell(0x0087b5, [-1.97, 0, 0.29, 0.04, 0.02], [-0.66, 0, 0.42, 0.4, 0.37],
    [-0.05, 0, 0.45, 0.32, 0.22], [0.11, 0, 0.45, 0.28, 0.14]);
  lights.panel(aqua, [-0.04, 0.315, -1.97], [-0.15, 0.765, -0.66], [0.15, 0.765, -0.66]);
  hull.shell(red, [0.05, 0, 0.46, 0.26, 0.19], [0.58, 0, 0.4, 0.21, 0.13],
    [1.72, 0, 0.19, 0.05, 0.04]);

  for (const side of [-1, 1]) {
    hull.side = lights.side = side;
    // 主翼。後縁に一段下がったフラップを重ねる。
    hull.wing(navy, [0.35, 0, -1.08, 1.46, 0.13], [2.55, 0.05, 1.22, 2, 0.06]);
    hull.wing(alloy, [1, -0.03, 0.93, 1.63, 0.07], [2.13, 0, 1.44, 2.06, 0.04]);
    hull.wing(white, [0.53, 0.08, -1.2, 1.11, 0.13], [2.05, 0.11, 0.27, 1.72, 0.07]);
    hull.wing(red, [2.04, 0.115, 0.24, 1.76, 0.074], [2.8, 0.18, 1.32, 2.17, 0.04]);
    hull.wing(white, [2.34, 0.145, 0.66, 1.95, 0.07], [2.43, 0.151, 0.79, 2, 0.067]);
    hull.panel(navy, [1.56, 0.198, -0.105], [1.77, 0.19, 0.095], [2.025, 0.19, 1.63],
      [1.835, 0.19, 1.55]);
    hull.panel(red, [1.37, 0.205, -0.28], [1.49, 0.2, -0.17], [1.69, 0.198, 1.48],
      [1.47, 0.205, 1.4]);
    hull.shell(navy, [1.28, 2.78, 0.17, 0.05, 0.05], [1.94, 2.78, 0.17, 0.063, 0.066]);
    lights.shell(aqua, [1.92, 2.78, 0.17, 0.066, 0.075], [2.23, 2.78, 0.17, 0.05, 0.065]);

    // 左右の推進ユニット、通気口、斜めに張り出す尾翼
    hull.shell(navy, [-1.19, 0.62, -0.02, 0.29, 0.25], [-0.04, 0.68, 0, 0.46, 0.42],
      [1.48, 0.68, 0, 0.4, 0.41], [1.83, 0.68, 0, 0.34, 0.34]);
    hull.shell(white, [-1.38, 0.6, 0.04, 0.14, 0.12], [-0.54, 0.68, 0.03, 0.47, 0.38],
      [0.73, 0.68, 0.04, 0.47, 0.45], [1.31, 0.68, 0, 0.43, 0.45]);
    hull.shell(red, [1.29, 0.68, 0, 0.43, 0.45], [1.51, 0.68, 0, 0.43, 0.45]);
    hull.shell(alloy, [1.62, 0.68, 0, 0.4, 0.4], [1.79, 0.68, 0, 0.375, 0.375]);
    lights.shell(0x009ffa, [1.82, 0.68, 0, 0.3, 0.3], [1.86, 0.68, 0, 0.3, 0.3]);
    lights.shell(aqua, [1.86, 0.68, 0, 0.25, 0.25], [1.87, 0.68, 0, 0.25, 0.25]);
    for (let i = 0; i < 3; i++) {
      const z = -0.44 + i * 0.17, y = 0.4 + i * 0.01;
      hull.panel(navy, [0.55, y, z], [0.81, y, z], [0.79, y + 0.004, z + 0.1],
        [0.53, y + 0.004, z + 0.1]);
    }
    hull.fin(navy, [0.79, 0.25, -0.03, 1.55, 0.105], [1.34, 1.05, 1.48, 1.97, 0.045]);
    hull.fin(white, [0.88, 0.4, 0.25, 1.36, 0.11], [1.13, 0.79, 0.92, 1.76, 0.11]);
    hull.fin(red, [1.13, 0.79, 0.92, 1.76, 0.11], [1.28, 1, 1.23, 1.9, 0.085]);
    hull.fin(white, [1.28, 1, 1.23, 1.9, 0.085], [1.315, 1.05, 1.31, 1.94, 0.076]);
    hull.fin(red, [1.315, 1.05, 1.31, 1.94, 0.076], [1.46, 1.28, 1.69, 2.04, 0.03]);
  }
}

const armor = 0x31244b, violet = 0x8047b6, shadow = 0x1f1233, pink = 0xff135d;

function drone(kind: Kind, hull: Facets, lights: Facets) {
  const boss = kind === 'boss', heavy = kind === 'heavy';
  const trim = heavy ? amber : violet;
  const glow = heavy ? 0xff5500 : pink;
  const radius = heavy ? 1.1 : 0.79;
  hull.shell(armor, [-0.73, 0, 0, radius, radius], [0.35, 0, 0, radius * 1.15, radius * 1.15],
    [1.44, 0, 0.2, 0.05, 0.05]);
  hull.shell(shadow, [-0.96, 0, 0, radius * 0.83, radius * 0.83], [-0.71, 0, 0, radius, radius]);
  lights.shell(glow, [-1, 0, 0, radius * 0.69, radius * 0.69], [-1.22, 0, 0, radius * 0.4, radius * 0.4]);
  lights.shell(0xfff1c0, [-1.23, 0, 0, radius * 0.34, radius * 0.34], [-1.3, 0, 0, 0.12, 0.16]);

  for (const side of [-1, 1]) {
    hull.side = lights.side = side;
    if (kind === 'scout') {
      hull.wing(shadow, [0.42, 0.12, -0.9, 0.83, 0.26], [1.85, 0.88, -0.03, 1.1, 0.04]);
      hull.wing(trim, [0.57, 0.18, -1, 0.5, 0.25], [1.9, 1.05, -0.14, 0.88, 0.02]);
      lights.wing(glow, [0.42, 0.02, -1, 0, 0.1], [1.76, 0.78, -0.18, 0.16, 0.04]);
      hull.fin(armor, [0.49, -0.12, -0.66, 0.45, 0.32], [1.27, -0.98, -1.24, -1.11, 0.02]);
    } else if (heavy) {
      hull.wing(shadow, [0.45, 0, -0.57, 0.85, 0.65], [3, 0, -0.1, 0.6, 0.35]);
      hull.shell(armor, [-1.24, 1.69, 0, 0.66, 0.65], [0.26, 1.81, 0, 1.19, 1.22],
        [1.56, 1.81, 0, 0.77, 0.83]);
      hull.shell(shadow, [-1.27, 1.69, 0, 0.49, 0.49], [-1.16, 1.69, 0, 0.58, 0.58]);
      lights.shell(amber, [-1.29, 1.69, 0, 0.22, 0.22], [-1.27, 1.69, 0, 0.28, 0.28]);
      for (const y of [-1, 1]) {
        hull.wing(amber, [1, 0.79 * y, -1.05, 1.4, 0.29], [1.94, 1.06 * y, -0.89, 1.35, 0.38],
          [2.85, y * 0.36, -0.8, 0.8, 0.15]);
        lights.wing(glow, [1.12, 0.31 * y, -1.26, 0.1, 0.14], [2.88, 0.12 * y, -0.82, 0.4, 0.07]);
      }
    } else {
      // 高速機と旗艦は同じ骨格。旗艦は翼を分割して後縁に大きな房を付ける。
      hull.wing(shadow, [0.34, 0.09, -0.94, 1, 0.36], [1.85, 0.53, -0.32, 1.94, 0.18],
        [2.4, -0.75, 0.62, 2.04, 0.055]);
      hull.wing(trim, [0.48, 0.43, -1.31, 0.9, 0.2], [1.85, 0.64, -0.45, 0.68, 0.18],
        [2.4, -0.75, 0.6, 1.13, 0.018]);
      lights.wing(glow, [0.52, 0.29, -1.21, -0.52, 0.08], [1.85, 0.38, -0.43, 0.55, 0.08],
        [2.34, -0.66, 0.55, 1.09, 0.02]);
      hull.fin(armor, [0.77, -0.1, -0.83, 1.22, 0.22], [1.12, -0.7, -1.87, -1.61, 0.04]);
      if (boss) {
        hull.fin(trim, [0.27, 0.5, -0.69, 1.47, 0.34], [1.03, 1.42, 0.34, 0.66, 0.02]);
        hull.fin(violet, [0.43, 0.31, -0.64, 1.26, 0.52], [1.44, -1.36, -0.82, -0.55, 0.07]);
        lights.fin(glow, [0.45, 0.15, -0.91, 0.55, 0.1], [1.35, -1.25, -0.9, -0.68, 0.04]);
        for (let i = 0; i < 4; i++) {
          const x = 1.75 + i * 0.38, y = 0.19 - i * 0.07;
          hull.wing(armor, [x - 0.6, y, -0.09, 1.43, 0.32], [x, y + 0.47, -0.73, 1.13, 0.22],
            [x + 0.86, y + 1.05, -1.8, -1.63, 0.02]);
          lights.wing(glow, [x - 0.26, y, -0.7, 0.21, 0.08], [x + 0.8, y + 0.95, -1.74, -1.55, 0.035]);
        }
      }
    }
  }
}

// テクスチャを持たず、頂点色の減衰と加算合成だけで発光を表現する。
function halo(color: number, radius: number) {
  const ring = new THREE.RingGeometry(0, radius, 16, 8);
  const points = ring.getAttribute('position');
  const colors = [];
  for (let i = 0; i < points.count; i++) {
    const strength = (1 - Math.hypot(points.getX(i), points.getY(i)) / radius) ** 2;
    colors.push(strength, strength, strength);
  }
  ring.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const glow = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({
    color, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true,
    depthWrite: false, side: THREE.DoubleSide, fog: false, forceSinglePass: true, opacity: 0.55,
  }));
  glow.name = 'glow';
  return glow;
}

function corona() {
  const dial = new Facets();
  for (let i = 0; i < 24; i++) {
    const a = Math.PI * i / 12;
    const polar = (r: number, offset: number): Point =>
      [r * Math.cos(a + offset), r * Math.sin(a + offset), -1.39];
    dial.panel(i % 3 === 0 ? 0xffe3ba : pink,
      polar(0.63, 0), polar(0.63, 0.19), polar(0.8, 0.24), polar(0.8, 0.05));
    if (i % 3 === 0) dial.panel(0xff537c, polar(0.86, -0.08), polar(1.12, 0.1), polar(0.86, 0.28));
  }
  const ring = dial.mesh(false);
  ring.name = 'corona';
  return ring;
}

export function createAircraft(kind: Kind | 'player'): THREE.Group {
  const group = new THREE.Group();
  const hull = new Facets(), lights = new Facets();
  if (kind === 'player') {
    racer(hull, lights);
    const plume = new Facets();
    plume.shell(0x25dfff, [0, 0, 0, 0.25, 0.25], [1, 0, 0, 0, 0]);
    plume.shell(0xfaffff, [0, 0, 0, 0.205, 0.205], [1.25, 0, 0, 0, 0]);
    const jet = plume.mesh(false);
    jet.name = 'plume';
    const light = halo(0x00cdff, 0.98);
    for (const p of exhausts) {
      const engine = jet.clone();
      engine.position.set(...p);
      const bloom = light.clone();
      bloom.position.set(...p);
      bloom.position.z += 0.18;
      group.add(engine, bloom);
    }
  } else {
    drone(kind, hull, lights);
    const eye = halo(kind === 'heavy' ? 0xff8b00 : pink, 1.55);
    eye.position.z = -1.41;
    group.add(eye);
    if (kind === 'boss') group.add(corona());
  }
  group.add(hull.mesh(true), lights.mesh(false));
  if (kind === 'boss') {
    for (const part of group.children) {
      if (part instanceof THREE.Mesh) part.geometry.scale(2.94, 2.94, 2.94);
      part.position.multiplyScalar(2.94);
    }
  }
  return group;
}

export function animateAircraft(group: THREE.Group, time: number, power: number) {
  for (const part of group.children) {
    if (part.name === 'plume') {
      part.scale.z = (0.53 + power * 1.7) * (1 + 0.11 * Math.sin(48 * time + part.position.x));
    } else if (part.name === 'glow') {
      part.scale.setScalar(1 + power * 0.4 + 0.1 * Math.sin(9 * time));
    } else if (part.name === 'corona') {
      part.rotation.z = 0.8 * time;
    }
  }
}
