// Очистка зерна после расчёта света. Освещение отделяется от рисунка материалов,
// сглаживается с учётом формы предметов и снова умножается на рисунок: текстуры остаются резкими.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GRADE } from './lighting.js';

const quadVertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

function guideMaterial(source, kind) {
  const map = source.map ?? null;
  return new THREE.ShaderMaterial({
    side: source.side,
    defines: { [kind]: 1 },
    uniforms: {
      map: { value: map }, hasMap: { value: !!map }, uvT: { value: map ? map.matrix : new THREE.Matrix3() },
      color: { value: source.color }, cut: { value: source.alphaTest || 0 },
      light: { value: source.emissive && source.emissive.r + source.emissive.g + source.emissive.b > 0 && (!source.emissiveMap || !source.color.getHex()) }, // лампы, экран и вид из окна не трогаем
    },
    vertexShader: `
      uniform mat3 uvT; varying vec2 vUv; varying vec3 vN; varying float vD;
      void main() {
        vUv = (uvT * vec3(uv, 1.0)).xy;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vD = -p.z;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform bool hasMap, light; uniform vec3 color; uniform float cut;
      varying vec2 vUv; varying vec3 vN; varying float vD;
      void main() {
        vec4 t = hasMap ? texture2D(map, vUv) : vec4(1.0);
        if (t.a < cut) discard;
        #ifdef SHAPE
          gl_FragColor = vec4(normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), vD);
        #else
          gl_FragColor = light ? vec4(0.0) : vec4(t.rgb * color + 0.06, 1.0);
        #endif
      }`,
  });
}

const target = (w, h, samples = 0) => new THREE.WebGLRenderTarget(w, h, {
  type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, samples,
});

export function createDenoiser(renderer, scene, camera, w, h, expo) {
  const albedo = target(w, h, 4), shape = target(w, h), a = target(w, h), b = target(w, h);
  for (const [kind, rt] of [['ALBEDO', albedo], ['SHAPE', shape]]) {
    const before = [], background = scene.background;
    scene.background = null;
    scene.traverse(o => {
      if (!o.isMesh) return;
      before.push([o, o.material]);
      if (o.material.map?.matrixAutoUpdate) o.material.map.updateMatrix();
      o.material = guideMaterial(o.material, kind);
    });
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    before.forEach(([o, m]) => { o.material.dispose(); o.material = m; });
    scene.background = background;
  }

  const split = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { src: { value: null }, albedo: { value: albedo.texture } },
    vertexShader: quadVertex,
    fragmentShader: `
      uniform sampler2D src, albedo; varying vec2 vUv;
      void main() {
        vec4 k = texture2D(albedo, vUv);
        vec3 c = texture2D(src, vUv).rgb;
        gl_FragColor = vec4(k.a < 0.5 ? c : min(c / max(k.rgb / k.a, 0.06), vec3(12.0)), k.a);
      }`,
  }));
  const tan = Math.tan(camera.fov * Math.PI / 360);
  const smooth = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: {
      src: { value: null }, shape: { value: shape.texture }, px: { value: new THREE.Vector2(1 / w, 1 / h) },
      gap: { value: 1 }, sigma: { value: 1 }, lens: { value: new THREE.Vector2(tan * camera.aspect, tan) },
      shift: { value: camera.projectionMatrix.elements[9] }, // камера смотрит ровно, кадр сдвинут вниз
    },
    vertexShader: quadVertex,
    fragmentShader: `
      uniform sampler2D src, shape; uniform vec2 px, lens; uniform float gap, sigma, shift; varying vec2 vUv;
      float tone(vec3 c) { float l = dot(c, vec3(0.299, 0.587, 0.114)); return l / (1.0 + l); }
      vec3 place(vec2 uv, float d) { return vec3((uv * 2.0 - 1.0 + vec2(0.0, shift)) * lens, -1.0) * d; }
      void main() {
        vec4 c = texture2D(src, vUv), s = texture2D(shape, vUv);
        if (c.a < 0.5 || s.w <= 0.0) { gl_FragColor = c; return; }
        vec3 p = place(vUv, s.w), sum = vec3(0.0);
        float total = 0.0, t = tone(c.rgb);
        for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
          vec2 uv = vUv + vec2(float(x), float(y)) * gap * px;
          vec4 q = texture2D(src, uv), n = texture2D(shape, uv);
          if (q.a < 0.5 || n.w <= 0.0 || uv != clamp(uv, 0.0, 1.0)) continue;
          float k = exp(-float(x * x + y * y) / 3.0);
          k *= pow(max(dot(s.xyz, n.xyz), 0.0), 48.0);
          k *= exp(-abs(dot(s.xyz, place(uv, n.w) - p)) / 0.012);
          k *= exp(-abs(tone(q.rgb) - t) / sigma);
          sum += q.rgb * k; total += k;
        }
        gl_FragColor = vec4(total > 0.0 ? sum / total : c.rgb, c.a);
      }`,
  }));
  const join = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { src: { value: null }, albedo: { value: albedo.texture }, toneMappingExposure: { value: expo } },
    toneMapped: false,
    vertexShader: quadVertex,
    fragmentShader: `
      uniform sampler2D src, albedo; varying vec2 vUv;
${THREE.ShaderChunk.tonemapping_pars_fragment}
      ${GRADE}
      void main() {
        vec4 k = texture2D(albedo, vUv), c = texture2D(src, vUv);
        vec3 l = develop(k.a < 0.5 ? c.rgb : c.rgb * max(k.rgb / k.a, 0.06), vUv);
        gl_FragColor = vec4(filmGrain(sRGBTransferOETF(vec4(l, 1.0)).rgb, gl_FragCoord.xy), 1.0);
      }`,
  }));

  const draw = (quad, src, to) => {
    quad.material.uniforms.src.value = src;
    renderer.setRenderTarget(to);
    quad.render(renderer);
  };
  return {
    /** Рисует очищенную картинку на холст. samples: сколько проходов уже посчитано. */
    show(texture, samples) {
      const auto = renderer.autoClear;
      renderer.autoClear = true;
      draw(split, texture, a);
      let from = a, to = b;
      const noise = Math.min(0.5, 1.6 / Math.sqrt(samples)); // чем больше проходов, тем бережнее
      for (let i = 0; i < 5; i++) {
        smooth.material.uniforms.gap.value = 2 ** i;
        smooth.material.uniforms.sigma.value = noise / 1.5 ** i;
        draw(smooth, from.texture, to);
        [from, to] = [to, from];
      }
      draw(join, from.texture, null);
      renderer.autoClear = auto;
    },
    dispose() {
      [albedo, shape, a, b].forEach(t => t.dispose());
      [split, smooth, join].forEach(q => { q.material.dispose(); q.dispose(); });
    },
  };
}
