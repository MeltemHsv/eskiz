// Очистка зерна после расчёта света. Освещение отделяется от рисунка материалов,
// сглаживается с учётом формы предметов и снова умножается на рисунок: текстуры остаются резкими.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Проявка снимка: плёночная кривая, лёгкое затемнение к краям и едва заметное зерно
const GRADE = `
  vec3 develop(vec3 c, vec2 uv) {
    c *= 1.0 - 0.14 * smoothstep(0.4, 0.85, length(uv - 0.5));
    c = AgXToneMapping(c);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, 1.0 + 0.1 * (1.0 - l)), 0.0);
    return min(pow(c, vec3(1.55)) * 1.24, vec3(1.0));
  }
  vec3 filmGrain(vec3 c, vec2 px) { return c + (fract(52.9829189 * fract(dot(px + fract(sin(floor(px.y)) * 91.7) * 37.0, vec2(0.06711056, 0.00583715)))) - 0.5) * 0.012; }`;
const quadVertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

function guideMaterial(source, kind) {
  const map = source.map ?? null;
  return new THREE.ShaderMaterial({
    side: source.side,
    defines: { [kind]: 1 },
    uniforms: {
      map: { value: map }, hasMap: { value: !!map }, uvT: { value: map ? map.matrix : new THREE.Matrix3() },
      color: { value: source.color || new THREE.Color('#fff') }, cut: { value: source.alphaTest || 0 },
      light: { value: source.isShaderMaterial || source.isMeshBasicMaterial || !source.userData.sheer && source.emissive && source.emissive.r + source.emissive.g + source.emissive.b > 0 && (!source.emissiveMap || !source.color.getHex()) }, // лампы, экран и вид из окна не трогаем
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

export function createDenoiser(renderer, scene, camera, w, h, expo, evening, n = 16) { // n: проходов сглаживания
  const albedo = target(w, h), shape = target(w, h), a = target(w, h), b = target(w, h);
  for (const [kind, rt] of [['ALBEDO', albedo], ['SHAPE', shape]]) {
    const before = [], background = scene.background;
    scene.background = null;
    scene.traverse(o => {
      if (!o.isMesh) return;
      before.push([o, o.material, o.visible]);
      if (o.material.transparent || o.material.colorWrite === false) { o.visible = false; return; } // стекло не мешает видеть рисунок за ним
      if (o.material.map?.matrixAutoUpdate) o.material.map.updateMatrix();
      o.material = guideMaterial(o.material, kind);
    });
    renderer.setClearColor(0, 0);
    if (kind === 'SHAPE') { renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); } else {
      // Рисунок материалов сглажен так же, как сама картинка, иначе по краям предметов остаются точки
      const view = camera.view, [ox, oy] = [view?.offsetX || 0, view?.offsetY || 0], auto = renderer.autoClear;
      const add = new FullScreenQuad(new THREE.ShaderMaterial({
        uniforms: { src: { value: a.texture } }, vertexShader: quadVertex, depthTest: false, depthWrite: false, transparent: true,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
        fragmentShader: `uniform sampler2D src; varying vec2 vUv; void main() { gl_FragColor = texture2D(src, vUv) / ${n}.0; }`,
      }));
      renderer.setRenderTarget(rt); renderer.clear();
      for (let i = 0; i < n; i++) {
        camera.setViewOffset(w, h, ox + (i + 0.5) / n - 0.5, oy + (i * 0.618034) % 1 - 0.5, w, h);
        renderer.setRenderTarget(a); renderer.clear(); renderer.render(scene, camera);
        renderer.autoClear = false;
        renderer.setRenderTarget(rt); add.render(renderer);
        renderer.autoClear = auto;
      }
      camera.setViewOffset(w, h, ox, oy, w, h);
      add.material.dispose(); add.dispose();
    }
    renderer.setRenderTarget(null);
    before.forEach(([o, m, v]) => { if (o.material !== m) o.material.dispose(); o.material = m; o.visible = v; });
    scene.background = background;
  }

  const soft = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false });
  const blur = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { src: { value: null }, expo: { value: expo } }, vertexShader: quadVertex,
    fragmentShader: 'uniform sampler2D src; uniform vec3 expo; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(src, vUv).rgb * expo, vec3(6.0)), 1.0); }',
  }));

  // Одиночные яркие и тёмные точки приводятся к соседям
  const calm = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { src: { value: null }, px: { value: new THREE.Vector2(1 / w, 1 / h) }, strict: { value: false }, wide: { value: 1 } }, vertexShader: quadVertex,
    fragmentShader: `
      uniform sampler2D src; uniform vec2 px; uniform bool strict; uniform float wide; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(src, vUv);
        vec3 lo = vec3(1e6), hi = vec3(-1.0), lo2 = lo, hi2 = hi; // второй по яркости сосед: пара точек рядом тоже уходит
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec4 q = texture2D(src, vUv + vec2(float(x), float(y)) * px);
          if ((x == 0 && y == 0) || q.a < 0.5) continue;
          hi2 = max(hi2, min(hi, q.rgb)); hi = max(hi, q.rgb);
          lo2 = min(lo2, max(lo, q.rgb)); lo = min(lo, q.rgb);
        }
        if (strict && c.a > 0.5) { // скопление искр: ярче 2,5 среднего вокруг не бывает
          float sum = 0.0, n = 0.0;
          for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
            vec4 q = texture2D(src, vUv + vec2(float(x), float(y)) * wide * px);
            if (q.a < 0.5) continue;
            float l = dot(q.rgb, vec3(0.2126, 0.7152, 0.0722));
            sum += l / (1.0 + l); n += 1.0;
          }
          sum = min(sum / max(n, 1.0), 0.95);
          c.rgb *= min(1.0, 2.5 * sum / (1.0 - sum) / max(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-4));
        }
        gl_FragColor = vec4(c.a < 0.5 || hi2.x < 0.0 ? c.rgb : clamp(c.rgb, lo2, hi2), c.a);
      }`,
  }));
  // Средний свет в кадре: по нему выставляется экспозиция, как автоматикой камеры
  const meter = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false });
  const gauge = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { src: { value: null } }, vertexShader: quadVertex,
    fragmentShader: 'uniform sampler2D src; varying vec2 vUv; void main() { vec4 c = texture2D(src, vUv); gl_FragColor = c.a < 0.5 ? vec4(0.0) : vec4(min(c.rgb, vec3(4.0)), 1.0); }',
  }));

  const split = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { src: { value: null }, albedo: { value: albedo.texture }, expo: { value: expo } },
    vertexShader: quadVertex,
    fragmentShader: `
      uniform sampler2D src, albedo; uniform vec3 expo; varying vec2 vUv;
      void main() {
        vec4 k = texture2D(albedo, vUv);
        vec3 c = texture2D(src, vUv).rgb * expo;
        // край лампы или окна наполовину светится сам: такие точки не делим
        gl_FragColor = k.a < 0.97 ? vec4(min(c, vec3(4.0)), 0.0) : vec4(min(c / max(k.rgb / k.a, 0.06), vec3(12.0)), 1.0);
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
    uniforms: { src: { value: null }, albedo: { value: albedo.texture }, soft: { value: soft.texture }, meter: { value: meter.texture }, middle: { value: evening ? 1.05 : 1.3 }, neutral: { value: evening ? 0.15 : 0.5 }, toneMappingExposure: { value: 1 } },
    toneMapped: false,
    vertexShader: quadVertex,
    fragmentShader: `
      uniform sampler2D src, albedo, soft, meter; uniform float middle, neutral; varying vec2 vUv;
${THREE.ShaderChunk.tonemapping_pars_fragment}
      ${GRADE}
      void main() {
        vec4 k = texture2D(albedo, vUv), c = texture2D(src, vUv);
        vec4 all = textureLod(meter, vec2(0.5), 12.0);
        vec3 mean = max(all.rgb / max(all.a, 0.01), 0.02), gain = pow(vec3(dot(mean, vec3(0.2126, 0.7152, 0.0722))) / mean, vec3(neutral));
        gain *= clamp(pow(middle / dot(mean, vec3(0.2126, 0.7152, 0.0722)), 0.85), 0.4, 4.0);
        vec3 l = c.a < 0.5 ? c.rgb : c.rgb * max(k.rgb / k.a, 0.06);
        vec3 h = (textureLod(soft, vUv, 1.0).rgb + textureLod(soft, vUv, 3.0).rgb + textureLod(soft, vUv, 4.0).rgb) / 3.0;
        l = develop(mix(l * mix(vec3(1.0), gain, k.a), h, 0.05), vUv); // светлые места чуть светятся, как в объективе
        gl_FragColor = vec4(filmGrain(sRGBTransferOETF(vec4(l, 1.0)).rgb, gl_FragCoord.xy), 1.0);
      }`,
  }));

  // Край предмета зернится дольше всего: в точке смешаны две поверхности. Направление края берём из чистого рисунка материалов
  // и усредняем картинку вдоль него: линия становится ровной, а поперёк остаётся резкой
  const line = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { src: { value: null }, albedo: { value: albedo.texture }, px: { value: new THREE.Vector2(1 / w, 1 / h) } }, vertexShader: quadVertex,
    fragmentShader: `
      uniform sampler2D src, albedo; uniform vec2 px; varying vec2 vUv;
      vec4 look(vec2 at) { vec4 k = texture2D(albedo, vUv + at * px); return vec4(sqrt(k.rgb), k.a); }
      void main() {
        vec4 c = texture2D(src, vUv), me = look(vec2(0.0)), gx = vec4(0.0), gy = vec4(0.0);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec4 q = look(vec2(float(x), float(y)));
          gx += q * float(x) * (y == 0 ? 2.0 : 1.0); gy += q * float(y) * (x == 0 ? 2.0 : 1.0);
        }
        float xx = dot(gx, gx), yy = dot(gy, gy), xy = dot(gx, gy), force = sqrt(xx + yy); // главное направление по всем каналам
        if (force < 0.12) { gl_FragColor = c; return; }
        float turn = 0.5 * atan(2.0 * xy, xx - yy);
        vec2 along = vec2(-sin(turn), cos(turn));
        vec3 sum = c.rgb; float total = 1.0;
        for (int i = -5; i <= 5; i++) {
          if (i == 0) continue;
          vec2 at = along * float(i); vec4 d = look(at) - me;
          float k = exp(-float(i * i) / 14.0) * exp(-dot(d, d) * 60.0);
          sum += texture2D(src, vUv + at * px).rgb * k; total += k;
        }
        gl_FragColor = vec4(mix(c.rgb, sum / total, smoothstep(0.12, 0.3, force)), c.a);
      }`,
  }));
  const flat = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });

  const draw = (quad, src, to) => {
    quad.material.uniforms.src.value = src;
    renderer.setRenderTarget(to);
    quad.render(renderer);
  };
  return {
    /** Рисует очищенную картинку на холст. samples: сколько проходов уже посчитано, noise: заметность зерна. */
    show(texture, samples, noise = Math.min(0.5, 1.6 / Math.sqrt(samples))) { // чем больше проходов, тем бережнее
      const auto = renderer.autoClear;
      renderer.autoClear = true;
      draw(blur, texture, soft);
      draw(split, texture, a);
      draw(gauge, a.texture, meter);
      let from = a, to = b;
      const tidy = () => { draw(calm, from.texture, to); [from, to] = [to, from]; };
      if (noise > 0.1) { calm.material.uniforms.strict.value = true; tidy(); calm.material.uniforms.wide.value = 2.3; tidy(); calm.material.uniforms.wide.value = 1; calm.material.uniforms.strict.value = false; tidy(); } // картинка из быстрых проходов и так чистая
      for (let i = 0; i < 5; i++) {
        smooth.material.uniforms.gap.value = 2 ** i;
        smooth.material.uniforms.sigma.value = noise / 1.5 ** i;
        draw(smooth, from.texture, to);
        [from, to] = [to, from];
      }
      tidy();
      if (noise > 0.1) { draw(join, from.texture, flat); draw(line, flat.texture, null); } else draw(join, from.texture, null);
      renderer.autoClear = auto;
    },
    dispose() {
      [albedo, shape, soft, meter, flat, a, b].forEach(t => t.dispose());
      [blur, calm, gauge, split, smooth, join, line].forEach(q => { q.material.dispose(); q.dispose(); });
    },
  };
}
