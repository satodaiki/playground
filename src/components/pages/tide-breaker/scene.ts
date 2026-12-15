import * as THREE from 'three';
import { createAircraft, animateAircraft, exhausts } from './aircraft';
import { createIslands } from './islands';
import { ocean } from './ocean';
import { rollTime, type Enemy, type Flight, type Kind, type Point } from './flight';
import { createEffects } from './effects';

function createRing() {
  const ring = new THREE.Group();
  const gold = new THREE.MeshBasicMaterial({ color: 0xffa600 });
  const white = new THREE.MeshBasicMaterial({ color: 0xfffde7 });
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(3.85, .17, 6, 48), gold));
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(3.68, .06, 6, 48), white));
  const segment = new THREE.TorusGeometry(4.1, .1, 5, 8, .53);
  for (let i = 0; i < 8; i++) {
    const part = new THREE.Mesh(segment, white);
    part.rotation.z = i * Math.PI / 4;
    ring.add(part);
  }
  return ring;
}

function contrails(player: THREE.Group) {
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, forceSinglePass: true,
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      void main(){
        float intensity = 1.-abs(vUv.x*2.-1.);
        vec3 col = mix(vec3(.0,.45,1.), vec3(.6,1.,1.), pow(intensity, 8.));
        gl_FragColor = vec4(col, intensity*intensity * pow(vUv.y, 1.35));
      }`,
  });
  const trails = [...exhausts, [-2.77, 0, 1.3], [2.77, 0, 1.3]].map(([x, y, z], i) => {
    const trail = new THREE.Mesh(plane, material);
    trail.position.set(x, i < 2 ? y : .18, z);
    trail.scale.x = i < 2 ? .92 : .11;
    player.add(trail);
    return trail;
  });
  return (length: number) => {
    for (const trail of trails) trail.scale.z = length;
  };
}

function disposeScene(scene: THREE.Scene) {
  const resources = new Set<THREE.BufferGeometry | THREE.Material>();
  scene.traverse(obj => {
    if (obj instanceof THREE.Mesh) {
      resources.add(obj.geometry);
      if (Array.isArray(obj.material)) obj.material.forEach(m => resources.add(m));
      else resources.add(obj.material);
    }
  });
  resources.forEach(r => r.dispose());
}

export function createScene(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(53, 1, .25, 390);
  const sea = ocean(scene);
  const islands = createIslands();
  const player = createAircraft('player');
  const trails = contrails(player);
  const ring = createRing();
  scene.add(islands.group, player, ring);

  // Reuse drone meshes across waves and restarts. Clones share GPU resources.
  const fleet: Record<Kind, THREE.Group[]> = { scout: [], striker: [], heavy: [], boss: [] };
  function placeEnemies(s: Flight, time: number) {
    const counts = { scout: 0, striker: 0, heavy: 0, boss: 0 };
    for (const list of Object.values(fleet)) for (const drone of list) drone.visible = false;
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      const pool = fleet[e.kind];
      const i = counts[e.kind]++;
      if (!pool[i]) {
        pool.push(pool.length ? pool[0].clone() : createAircraft(e.kind));
        scene.add(pool[i]);
      }
      const drone = pool[i];
      drone.visible = true;
      drone.position.copy(e);
      drone.rotation.set(0, Math.PI + e.x * .011, -e.bank);
      animateAircraft(drone, time, e.flash > 0 ? 1 : 0);
    }
    ring.visible = !!s.ring;
    if (s.ring) {
      ring.position.copy(s.ring);
      ring.rotation.z = time * 1.8;
    }
  }

  let w = 0, h = 0, quality = 1, needsRedraw = true;
  function resize() {
    needsRedraw = true;
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    const scale = Math.min(window.devicePixelRatio, 1.6, Math.sqrt(2300000 / (w * h)));
    renderer.setPixelRatio(scale * quality);
    renderer.setSize(w, h, false);
    overlay.width = Math.round(w * scale);
    overlay.height = Math.round(h * scale);
    overlay.getContext('2d')!.setTransform(scale, 0, 0, scale, 0, 0);
    camera.aspect = w / h;
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  const temp = new THREE.Vector3();
  function project(point: Point) {
    temp.copy(point).project(camera);
    return { x: (1 + temp.x) * w / 2, y: (1 - temp.y) * h / 2 };
  }
  const fx = createEffects(overlay, project);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const launchCamera = new THREE.PerspectiveCamera();
  const launchPose = new THREE.Object3D();
  let bank = 0;
  function positionCamera(s: Flight, title: boolean, time: number, dt: number) {
    const p = s.player;
    const narrow = Math.min(1, Math.max(0, 1.15 - w / h));
    const launch = reduced ? 0 : 1 - THREE.MathUtils.smoothstep(s.time, 0, .8);
    if (title || launch) {
      const portrait = w / h < .9;
      camera.fov = portrait ? 61 : 53;
      camera.position.set(0, 10, 12);
      camera.rotation.set(portrait ? -.082 : -.123, 0, -.038, 'YXZ');
      // Position the hero in camera space, preserving the silhouette on narrow displays.
      const depth = 6.4;
      const view = 2 * depth * Math.tan(camera.fov * Math.PI / 360);
      const drift = reduced ? 0 : Math.sin(time * 1.2) * .075;
      player.position.set((portrait ? -.052 : .183) * view * w / h,
        (portrait ? -.063 : -.032) * view + drift, -depth)
        .applyQuaternion(camera.quaternion).add(camera.position);
      player.scale.setScalar(view * Math.min(w / h * (portrait ? .128 : .069), portrait ? .094 : .12));
      player.rotation.set(.22 + drift * .14, .47 + drift * .46, .29 + drift, 'YXZ');
      trails(11);
      bank = 0;
      if (!title) {
        launchCamera.copy(camera, false);
        launchPose.copy(player, false);
      }
    }
    if (!title) {
      const power = Math.sin(Math.PI * s.roll / rollTime);
      const tilt = reduced ? 0 : fx.shake();
      bank += (p.vx * .0019 - bank) * (1 - Math.exp(-6 * dt));
      const depth = 15 + narrow * 10;
      camera.position.set(p.x * (.85 + .15 * narrow) + tilt, p.y * .76 + 7.4 + narrow * 2 + tilt, depth);
      camera.rotation.set(-.157, p.x * (.013 - narrow * .007), reduced ? 0 : bank, 'YXZ');
      camera.fov = 53 + narrow * 14 + (reduced ? 0 : 7 * power);
      player.position.copy(p);
      player.rotation.set(p.vy * .014, -p.vx * .009,
        -p.vx * .022 + (reduced ? 0 : s.spin * Math.PI * 2 * (1 - s.roll / rollTime)), 'YXZ');
      player.scale.setScalar(.88);
      trails(power * 6 + 5);
      if (launch) {
        camera.position.lerp(launchCamera.position, launch);
        camera.quaternion.slerp(launchCamera.quaternion, launch);
        camera.fov = THREE.MathUtils.lerp(camera.fov, launchCamera.fov, launch);
        player.position.lerp(launchPose.position, launch);
        player.quaternion.slerp(launchPose.quaternion, launch);
        player.scale.lerp(launchPose.scale, launch);
        trails(9);
      }
    }
    player.visible = s.result !== 'over' && (s.invincible < .1 || reduced || Math.sin(time * 27) < .7);
    animateAircraft(player, time, title ? .32 : s.roll > 0 || s.boost > 0 ? 1 : .1);
    camera.updateProjectionMatrix();
  }

  let samples = 0, slow = 0;
  return {
    focus(enemies: Enemy[], pointer: { x: number; y: number }) {
      let best = Math.max(64, Math.min(w, h) * .2);
      let target: Enemy | undefined;
      for (const e of enemies) {
        const center = project(e);
        const distance = Math.hypot(pointer.x - center.x, pointer.y - center.y);
        if (distance < best && e.z < -1) {
          best = distance;
          target = e;
        }
      }
      return target;
    },
    invalidate() { needsRedraw = true; },
    draw(s: Flight, time: number, title: boolean, dt: number, pointer: { x: number; y: number } | null) {
      if (dt === 0 && !needsRedraw) return;
      if (++samples > 60) {
        if (slow > 32 && quality > .65) {
          quality *= .8;
          resize();
        }
        samples = slow = 0;
      }
      if (dt > .028) slow++;
      needsRedraw = false;
      sea.update(s, time, title);
      islands.update(title ? 0 : s.distance, time);
      positionCamera(s, title, time, dt);
      placeEnemies(s, time);
      renderer.render(scene, camera);
      fx.draw(s, w, h, time, title, dt, pointer, reduced);
    },
    reset: fx.reset,
    dispose() {
      observer.disconnect();
      sea.dispose();
      disposeScene(scene);
      renderer.dispose();
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
}
