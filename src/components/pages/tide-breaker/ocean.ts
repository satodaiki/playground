import {
  CanvasTexture, Color, Fog, HemisphereLight, DirectionalLight, Mesh, PlaneGeometry,
  ShaderMaterial, Vector3, type Scene,
} from 'three';
import type { Flight } from './flight';

// Bake cloud silhouettes once. The shader tints the highlights and undersides at sunset.
function cloudMap() {
  const canvas = document.createElement('canvas');
  canvas.width = 3072;
  canvas.height = 768;
  const c = canvas.getContext('2d')!;
  let seed = 641;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function puff(x: number, y: number, r: number, squash: number, color: string) {
    c.beginPath();
    c.ellipse(x, y, r, r * squash, 0, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  }
  for (const [cx, bottom, size] of [
    [600, 680, 320], [1060, 680, 188], [2250, 665, 243], [2520, 650, 230],
    [850, 630, 150], [1490, 724, 82], [1950, 693, 80], [1640, 735, 92],
  ]) {
    const puffs = Array.from({ length: 160 }, () => {
      const d = random() * 2 - 1;
      const h = (1 - Math.abs(d)) * size;
      const r = (0.03 + random() ** 2 * 0.22) * (h * 0.7 + size * 0.3);
      return { x: cx + d * size * 1.37, y: bottom - random() * h * .86 - r * 0.6, r };
    });
    for (const { x, y, r } of puffs) puff(x, y, r, 0.98, '#ffffff');
    for (const { x, y, r } of puffs) puff(x - r * 0.15, y + r * 0.2, r * 0.94, 0.89, '#e4e4e4');
    for (const { x, y, r } of puffs) {
      if (y > bottom - size * 0.64) puff(x, y + r * 0.55, r * 1.16, 0.55, '#bebebe');
    }
    for (let i = 0; i < 55; i++) {
      puff(cx + (random() - 0.5) * size * 3, bottom - random() * 0.2 * size, size * random() * 0.53,
        0.012 + random() * 0.055, i % 3 ? '#d9d9d9' : '#ffffff');
    }
  }
  return new CanvasTexture(canvas);
}

const sky = `
  uniform sampler2D clouds;
  uniform float time, travel, dusk, night;
  uniform vec3 ship;
  varying vec3 ray;
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 g = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(g), hash(g + vec2(1,0)), f.x),
               mix(hash(g + vec2(0,1)), hash(g + 1.), f.x), f.y);
  }
  vec3 palette(vec3 day, vec3 sunset, vec3 midnight) {
    return mix(mix(day, sunset, dusk), midnight, night);
  }
  void main() {
    vec3 dir = normalize(ray);
    vec2 uv = dir.xy / max(.1, -dir.z);
    vec2 sun = vec2(.26, .21 - .128 * dusk + .085 * night);
    vec3 sunlight = palette(vec3(1.,.99,.85), vec3(1.,.68,.27), vec3(.42,.9,1.));
    vec3 horizon = palette(vec3(.74,.945,1.), vec3(1.,.665,.456), vec3(.456,.417,.78));
    vec3 col;
    if(dir.y >= 0.) {
      vec3 blue = palette(vec3(.015,.29,.744), vec3(.26,.16,.59), vec3(.016,.037,.192));
      vec3 middle = palette(vec3(.05,.708,.97), vec3(.99,.37,.453), vec3(.18,.15,.48));
      col = mix(horizon, middle, smoothstep(.0,.22,dir.y));
      col = mix(col, blue, smoothstep(.11,.55,dir.y));
      vec2 st = uv * 360.;
      float stars = step(.994, hash(floor(st))) * (1. - smoothstep(.0,.43,length(fract(st)-.5)));
      col += stars * night * smoothstep(.04,.2,dir.y);
      float shine = distance(uv, sun);
      col += sunlight * .17 * exp(-5.*shine);
      vec4 cloud = texture2D(clouds, vec2(.5 + (uv.x + .035*sin(time*.07))*.34, uv.y*1.36));
      vec3 shadow = palette(vec3(.53,.77,.97), vec3(.61,.24,.52), vec3(.18,.19,.48));
      vec3 white = palette(vec3(1.,1.,1.), vec3(1.,.89,.67), vec3(.48,.56,.94));
      col = mix(col, mix(shadow, white, smoothstep(.70,1.,cloud.r)), cloud.a);
      col += sunlight * (.42 * exp(-12.*shine) + .15 * exp(-26.*abs(uv.y-sun.y) - 4.*shine));
      col = mix(col, sunlight*1.55, 1.-smoothstep(.06,.063,shine));
      float ridge = noise(vec2(uv.x * 9.,0.))*.063 + noise(vec2(uv.x*27.,1.))*.028;
      ridge *= smoothstep(.0,.36,abs(uv.x));
      col = mix(col, horizon*.86, 1.-smoothstep(ridge-.001,ridge+.001,uv.y));
    } else {
      // Intersect each view ray with the ocean in world space. Two scales of
      // stretched ripples break up the reflected sky and the sun's glitter path.
      vec2 p = cameraPosition.xz - dir.xz * (cameraPosition.y / dir.y);
      vec2 q = vec2(p.x, p.y - travel);
      float far = 1.-smoothstep(.015,.22,-dir.y);
      float ripple = noise(q*vec2(.37,1.36) + vec2(time*.44, -time*.36));
      float fine = noise(q*vec2(1.16, 4.9) + ripple + time*.53);
      float swell = noise(q*vec2(.125,.3) + .24*ripple + time*.17);
      float waves = .57*ripple + .43*fine;
      vec3 deep = palette(vec3(.0,.173,.458), vec3(.028,.119,.366), vec3(.011,.022,.172));
      vec3 aqua = palette(vec3(.0,.84,.886), vec3(.62,.34,.55), vec3(.027,.38,.627));
      col = mix(deep, aqua, clamp(.12 + swell*.65 + waves*.48 - .3*abs(dir.y),0.,1.));
      col += .18*aqua*smoothstep(.61,.64,ripple);
      col += .22*sunlight*smoothstep(.72,.76,waves);
      col = mix(col, horizon*.82, far * .83);
      float glitter = abs(uv.x - sun.x + (swell-.5)*.19);
      float glow = exp(-glitter * 6.);
      col += sunlight * glow * (.125 + .23*far);
      col += sunlight * 1.7 * smoothstep(.83,.94,waves + glow*.32 - .18*abs(dir.y)) * (1.-.94*far);
      vec2 delta = (p - ship.xz) / vec2(3.,1.8);
      col *= .66 + .34*smoothstep(.04,1.,dot(delta,delta));
    }
    gl_FragColor = vec4(col,1.);
  }
`;

// One full-screen pass. Ray directions use the same projection as the islands and aircraft.
export function ocean(scene: Scene) {
  const clouds = cloudMap();
  const uniforms = {
    clouds: { value: clouds }, time: { value: 0 }, travel: { value: 0 },
    dusk: { value: 0 }, night: { value: 0 }, ship: { value: new Vector3() },
  };
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthWrite: false, depthTest: false, uniforms,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = vec3((position.x + projectionMatrix[2].x)/projectionMatrix[0].x,
          (position.y + projectionMatrix[2].y)/projectionMatrix[1].y, -1.) * mat3(viewMatrix);
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: sky,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  const fog = new Fog(0xbdeefa, 42, 292);
  const sun = new DirectionalLight(0xfff0c8, 2);
  sun.position.set(-0.7, 1, 0.4);
  const fill = new HemisphereLight(0xfff5ff, 0x6894bd, 1.95);
  const sunset = new Color(0xff976f);
  const dark = new Color(0x60569c);
  const moon = new Color(0x749fff);
  scene.add(mesh, sun, fill);
  scene.fog = fog;
  return {
    update(s: Flight, time: number, title: boolean) {
      const dusk = Math.min(1, Math.max(0, (s.time - 40) / 7));
      const night = Math.max(0, Math.min(1, (s.time - 90) / 7, (153 - s.time) / 7));
      uniforms.time.value = time;
      uniforms.travel.value = title ? time * 2 : s.distance;
      uniforms.dusk.value = dusk;
      uniforms.night.value = night;
      uniforms.ship.value.copy(s.player);
      fog.color.set(0xbdeefa).lerp(sunset, dusk).lerp(dark, night);
      sun.color.set(0xfff0c8).lerp(sunset, dusk).lerp(moon, night);
      fill.intensity = 1.95 - dusk * .5 - night * .48;
    },
    dispose: () => clouds.dispose(),
  };
}
