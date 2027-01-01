import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

const noise = `
  float hash3(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(mix(hash3(i), hash3(i+vec3(1,0,0)), f.x), mix(hash3(i+vec3(0,1,0)), hash3(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(hash3(i+vec3(0,0,1)), hash3(i+vec3(1,0,1)), f.x), mix(hash3(i+vec3(0,1,1)), hash3(i+vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ return noise(p)*.5+noise(p*2.03)*.25+noise(p*4.1)*.125+noise(p*8.2)*.0625; }`;

export function createSky(moonDirection) {
  const uniforms = {
    time: { value: 0 }, moon: { value: moonDirection.clone() }, size: { value: .1 }, phase: { value: 1 },
    horizon: { value: new THREE.Color(.017, .034, .074) }, zenith: { value: new THREE.Color(.0012, .0026, .0085) },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `precision highp float; varying vec3 vDir; uniform vec3 moon, horizon, zenith; uniform float time, size, phase; ${noise}
      void main(){
        vec3 d = normalize(vDir); float h = max(d.y, 0.);
        vec3 col = mix(horizon, zenith, pow(smoothstep(0., .55, h), .55));
        float m = max(dot(d, moon), 0.);
        col += vec3(.5,.62,.9)*(pow(m, 6.)*.022 + pow(m, 60.)*.07 + pow(m, 600.)*.13);
        // stars
        vec3 p = d*210.; vec3 cell = floor(p); float s = hash3(cell);
        if (s > .9965 && d.y > .01) {
          float size2 = .1+.28*fract(s*7919.);
          float twinkle = .7+.3*sin(time*1.7+s*9000.);
          col += vec3(.8,.88,1.)*smoothstep(size2, 0., length(fract(p)-.5))*twinkle*(.35+1.6*fract(s*3571.))*smoothstep(.02,.25,d.y);
        }
        // moon
        vec3 r = normalize(cross(vec3(0,1,0), moon)), u = cross(moon, r);
        vec2 q = vec2(dot(d, r), dot(d, u))/size; float r2 = dot(q, q);
        if (m > .5 && r2 < 1.1) {
          vec3 n = vec3(q, sqrt(max(0., 1.-r2)));
          float seas = smoothstep(.34, .62, fbm(n*1.9+4.7));
          float rough = fbm(n*9.+2.);
          float pit = smoothstep(.55,.75,noise(n*13.))*.12;
          vec3 sun = normalize(vec3(sin(phase), .18, cos(phase)));
          float lit = smoothstep(-.08, .42, dot(n, sun) + (rough-.45)*.16);
          vec3 face = vec3(.93,.95,1.)*(1.-.62*seas)*(.66+.62*rough)*(1.-pit);
          vec3 body = face*lit*1.12 + vec3(.01,.014,.026)*(.6+rough);
          col = mix(body, col, smoothstep(.985, 1.015, sqrt(r2)));
        }
        // thin cloud, brighter close to the moon
        vec2 c = d.xz/(d.y+.12);
        float cloud = smoothstep(.42,.85, fbm(vec3(c*vec2(.55,1.7)+vec2(time*.006,0.), time*.008)))*smoothstep(.0,.06,d.y)*smoothstep(.6,.1,d.y);
        col = mix(col, vec3(.024,.038,.072)+vec3(.55,.63,.8)*pow(m,24.)*.3, cloud*.6);
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return { sky, uniforms };
}

// Low hills that break up the line between water and sky.
export function createHills(random) {
  const points = 420, positions = [], colors = [], index = [];
  for (const [layer, [radius, height, shade]] of [[640, 46, 1], [470, 26, .52]].entries()) {
    const base = positions.length / 3;
    const shifts = Array.from({ length: 6 }, random);
    for (let i = 0; i <= points; i++) {
      const a = i / points * Math.PI * 2;
      let y = 0;
      for (let k = 0; k < 6; k++) y += Math.sin(a * (3 + k * k * 2.3 | 0) + shifts[k] * 7 + layer) / (1 + k * .9);
      y = Math.max(.5, height * (.34 + y * .23));
      positions.push(Math.sin(a) * radius, -2, Math.cos(a) * radius, Math.sin(a) * radius, y, Math.cos(a) * radius);
      colors.push(.016 * shade, .031 * shade, .067 * shade, .007 * shade, .014 * shade, .032 * shade);
      if (i < points) { const n = base + i * 2; index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  const hills = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
  hills.frustumCulled = false;
  return hills;
}

export const RIPPLES = 10;

export function createWater(size, moonDirection) {
  const shader = {
    name: "NightWater",
    uniforms: {
      tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null },
      time: { value: 0 }, moon: { value: moonDirection.clone() }, calm: { value: 1 },
      ripples: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -100, 0)) },
      horizon: { value: new THREE.Color(.017, .034, .074) },
    },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
      void main(){ vUv = textureMatrix*vec4(position,1.); vec4 w = modelMatrix*vec4(position,1.); vWorld = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `precision highp float;
      uniform sampler2D tDiffuse; uniform float time, calm; uniform vec3 moon, horizon; uniform vec4 ripples[${RIPPLES}];
      varying vec4 vUv; varying vec3 vWorld;
      vec2 wave(vec2 p, vec2 dir, float f, float s){ return dir*cos(dot(p, dir)*f + time*s); }
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec3 view = cameraPosition-vWorld; float far = length(view); view /= far;
        vec2 p = vWorld.xz; vec2 warp = vec2(n2(p*.35+time*.12), n2(p*.35-time*.1+9.))*2.6;
        vec2 slope = vec2(0.);
        slope += wave(p+warp, vec2(.28,.96), 1.25, .9)*.55;
        slope += wave(p-warp, vec2(-.62,.78), 2.1, 1.3)*.34;
        slope += wave(p+warp*1.4, vec2(.83,.55), 3.7, 1.7)*.2;
        slope += (vec2(n2(p*3.1+time*.5), n2(p*3.1+40.-time*.45))-.5)*.8;
        slope *= .046*calm/(1.+far*.02);
        for (int i=0;i<${RIPPLES};i++) {
          vec2 to = p-ripples[i].xy; float r = length(to); float age = time-ripples[i].z;
          if (age < 5.) { float front = age*2.3; float band = exp(-pow((r-front)*1.25,2.)); slope += to/max(r,.01)*cos((r-front)*6.)*band*ripples[i].w*exp(-age*.75); }
        }
        vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
        vec2 uv = vUv.xy/vUv.w;
        vec2 push = slope*vec2(1.1, 2.4)/(1.+far*.03);
        // Water smears a reflection along the line to the viewer, so blur it vertically.
        float spread = .012+.03/(1.+far*.06);
        vec3 glass = vec3(0.); float total = 0.;
        for (int i=0;i<5;i++) { float o = float(i)-2.; float w = exp(-o*o*.32);
          glass += min(texture2D(tDiffuse, uv+push+vec2(0., o*spread*.42)).rgb, vec3(1.6))*w; total += w; }
        glass /= total;
        float f = .035+.965*pow(1.-max(dot(view, n), 0.), 4.2);
        vec3 body = vec3(.0016,.0032,.0075);
        vec3 col = mix(body, glass*.94, clamp(f+.16, 0., 1.));
        vec3 bounce = reflect(-view, n);
        float glint = pow(max(dot(bounce, normalize(moon+vec3(0.,-.02,0.))), 0.), 900.);
        col += vec3(.8,.88,1.)*glint*.3;
        col = mix(col, horizon*.82, smoothstep(140., 620., far)*.9);
        gl_FragColor = vec4(col, 1.);
      }`,
  };
  const water = new Reflector(new THREE.PlaneGeometry(1800, 1800), { shader, textureWidth: size[0], textureHeight: size[1], clipBias: .002, multisample: 0 });
  water.rotation.x = -Math.PI / 2;
  water.frustumCulled = false;
  return water;
}

// What the dark objects reflect: a tall moonlit window, a cool horizon and a low fill.
export function createSurroundings(renderer) {
  const room = new THREE.Scene();
  const add = (color, w, h, x, y, z) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), side: THREE.DoubleSide }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  };
  room.background = new THREE.Color(.006, .01, .02);
  add([5.2, 5.9, 7.4], 5, 9, -9, 5, 3);
  add([1.5, 1.9, 2.8], 2.5, 10, 9.5, 3, 4);
  add([3.4, 4, 5.4], 9, 5, 3, 7, -10);
  add([.12, .18, .32], 40, 3, 0, 1, -14);
  add([.1, .15, .28], 40, 3, 0, 1, 14);
  const maker = new THREE.PMREMGenerator(renderer);
  const map = maker.fromScene(room, .035).texture;
  maker.dispose();
  return map;
}
