import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh,
  MeshLambertMaterial, Vector3,
} from 'three';

const TAU = Math.PI * 2;

// 島ごとに地形・植生・建物をまとめ、回る羽根だけを別メッシュにする。
class Facets {
  private positions: number[] = [];
  private colors: number[] = [];
  private color = new Color();

  private triangle(a: Vector3, b: Vector3, c: Vector3, tint: number) {
    const color = this.color.setHex(tint);
    for (const p of [a, b, c]) {
      this.positions.push(p.x, p.y, p.z);
      this.colors.push(color.r, color.g, color.b);
    }
  }

  join(bottom: Vector3[], top: Vector3[], tint: number) {
    // 2点なら1枚の板、3点以上なら閉じた柱。
    const sides = bottom.length === 2 ? 1 : bottom.length;
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % bottom.length;
      this.triangle(bottom[i], top[i], top[j], tint);
      this.triangle(bottom[i], top[j], bottom[j], tint);
    }
  }

  cap(ring: Vector3[], center: Vector3, tint: number) {
    ring.forEach((p, i) => this.triangle(p, center, ring[(i + 1) % ring.length], tint));
  }

  geometry() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

function circle(n: number, x: number, y: number, z: number, r: number) {
  return Array.from({ length: n }, (_, i) =>
    new Vector3(x + r * Math.cos(TAU * i / n), y, z + r * Math.sin(TAU * i / n)));
}

function palm(land: Facets, x: number, y: number, z: number, h: number) {
  const crown = new Vector3(x + 0.24 * h, y + h, z);
  land.join(circle(4, x, y, z, 0.045 * h), circle(4, crown.x, crown.y, z, 0.03 * h), 0x954737);
  for (let i = 0; i < 7; i++) {
    const angle = TAU * i / 7;
    const dx = h * Math.cos(angle);
    const dz = h * Math.sin(angle);
    const tip = crown.clone().add(new Vector3(dx * 0.68, (i % 3 - 1) * 0.27 * h, dz * 0.68));
    const edge = (side: number) => new Vector3(
      crown.x + dx * 0.32 + side * dz * 0.12,
      crown.y + h * 0.23 + (tip.y - crown.y) / 2,
      crown.z + dz * 0.32 - side * dx * 0.12,
    );
    land.join([crown, edge(1)], [edge(-1), tip], i % 2 ? 0x2cb565 : 0x92db4a);
  }
}

function rotor() {
  const fan = new Facets();
  const hub = circle(8, 0, 0, 0, 0.09).map(p => new Vector3(p.x, p.z, 0.003));
  fan.cap(hub, new Vector3(0, 0, 0.115), 0xffffff);
  for (let i = 0; i < 3; i++) {
    const blade = (r: number, width: number) => [-1, 1].map(side =>
      new Vector3(width * side - r * r * 0.08, r, 0)
        .applyAxisAngle(new Vector3(0, 0, 1), i * TAU / 3));
    const root = blade(0, 0.025);
    const joint = blade(0.25, 0.062);
    const stripe = blade(0.82, 0.03);
    fan.join(root, joint, 0xc7e8f2);
    fan.join(joint, stripe, 0xffffff);
    fan.join(stripe, blade(1, 0.018), 0xff5929);
  }
  return fan.geometry();
}

export function createIslands() {
  const group = new Group();
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const blades = rotor();

  // 再出撃でも同じ海岸線になるよう、生成専用の乱数列を使う。
  let seed = 113;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function island(radius: number, height: number, turbine: boolean) {
    const land = new Facets();
    const shore = circle(22, 0, 0, 0, radius).map(p => p.multiplyScalar(0.9 + random() * 0.16));
    const contour = (size: number, y: number) => shore.map(p =>
      new Vector3(p.x * size, y, p.z * size * 0.8));
    const surf = contour(1.16, 0.1).map((p, i) => p.multiplyScalar(0.99 - Math.sin(i * 2) * 0.03));
    const beach = contour(1, 0.16);
    land.join(contour(1.2, 0.1), surf, 0xc6fff9);
    land.join(surf, beach, 0x3ee3de);
    land.join(beach, contour(0.96, 0.19), 0xfaffff);
    land.join(contour(0.96, 0.19), contour(0.69, 0.82), 0xffde94);
    land.cap(contour(0.69, 0.82), new Vector3(0, 1.1, 0), 0x9bc852);

    // 切り立った岩壁に不揃いな棚を重ねる。上ほど日を受ける草地になる。
    function crag(x: number, z: number, r: number, h: number) {
      const base = circle(9, 0, 0, 0, r).map(p => p.multiplyScalar(0.8 + random() * 0.32));
      const lean = r * Math.sin(h) * 0.29;
      let ring = base.map(p => new Vector3(x + p.x, 0.1, z + p.z));
      function layer(width: number, level: number, color: number) {
        const next = base.map(p => new Vector3(
          x + lean * level + p.x * (width + random() * 0.13),
          h * (level + random() * 0.13),
          z + p.z * (width + random() * 0.13),
        ));
        land.join(ring, next, color);
        ring = next;
      }
      layer(0.78, 0.18, 0x22426b);
      layer(0.68, 0.66, 0x36728a);
      layer(0.59, 0.81, 0x487e7d);
      layer(0.63, 0.9, 0x0c9359);
      layer(0.48, 0.97, 0x52c451);
      land.cap(ring, new Vector3(x + lean, h * 1.08, z), 0x9cda44);
      for (const [i, p] of ring.entries()) {
        const size = Math.min(r * 0.34, 1.4) * (1 - (i % 4) / 6);
        const leaves = circle(5, p.x, p.y + 0.21 * size, p.z, size);
        land.cap(leaves, new Vector3(p.x, p.y - size, p.z), 0x087e59);
        land.cap(leaves, new Vector3(p.x, p.y + size, p.z), i % 2 ? 0x32cc79 : 0x77d641);
      }
    }

    crag(radius * 0.16, -radius * 0.1, radius * 0.58, height);
    crag(-radius * 0.38, -radius * 0.21, radius * 0.38, height * (0.4 + random() * 0.45));
    crag(radius * 0.06, radius * 0.33, radius * 0.32, height * (0.22 + random() * 0.37));
    for (let i = 0; i < 9; i++) {
      const p = shore[(i * 5) % shore.length];
      const size = radius * (0.046 + random() * 0.09);
      const x = p.x * (i % 2 ? 0.97 : 0.57);
      const z = p.z * (i % 2 ? 0.77 : 0.52);
      const rocks = circle(5, x, size * 0.71, z, size * 0.77);
      land.join(circle(5, x + size * 0.21, 0, z, size), rocks, 0x2a4b73);
      land.cap(rocks, new Vector3(x, size * (0.8 + random() * 0.63), z), 0x4a8d9e);
    }
    for (let i = 0; i < 6; i++) {
      const angle = (i + random() * 0.45) * TAU / 6;
      palm(land, radius * 0.72 * Math.cos(angle), 0.6, radius * 0.56 * Math.sin(angle), 1.8 + random() * 1.9);
    }

    const windmill = turbine ? new Mesh(blades, material) : null;
    if (windmill) {
      const x = -radius * 0.55;
      const z = radius * 0.33;
      palm(land, x - 0.21 * radius, 0.5, z * 0.71, 3.8);
      land.join(circle(7, x, 0, z, 0.76), circle(7, x, 2, z, 0.62), 0xff5929);
      land.join(circle(7, x, 2, z, 0.62), circle(7, x, 12, z, 0.31), 0xffffff);
      land.join(circle(7, x, 11.5, z, 0.58), circle(7, x, 12.6, z, 0.52), 0xffffff);
      windmill.position.set(x, 12, z + 0.65);
      windmill.scale.setScalar(6.4);
    }
    const mesh = new Mesh(land.geometry(), material);
    if (windmill) mesh.add(windmill);
    group.add(mesh);
    return { mesh, windmill };
  }

  const spacing = 34;
  const coast = Array.from({ length: 16 }, (_, i) => {
    const radius = i === 0 ? 16 : 8 + random() * 15;
    const height = i === 0 ? 22 : radius * (0.45 + random() * 1.3);
    const offset = 50 + i * spacing;
    const x = 22 + radius * 1.32 + (i === 0 ? 0 : random() * 24);
    return { ...island(radius, height, i % 5 === 0), offset, x: i % 2 ? -x : x };
  });

  function update(distance: number, time: number) {
    const length = coast.length * spacing;
    for (const { mesh, windmill, offset, x } of coast) {
      const z = distance - offset;
      const lap = Math.ceil((z - 56) / length);
      const depth = z - lap * length;
      mesh.position.set(lap % 2 ? -x : x, 0, depth);
      mesh.scale.y = Math.max(0, Math.min(1, (depth + 288) / 92));
      mesh.visible = depth > -288;
      if (windmill) windmill.rotation.z = time * 1.1 + offset;
    }
  }
  update(0, 0);
  return { group, update };
}
