// For test_page.mjs, loaded into the page: is the preview what the MMI will show?
//   fileView: a finished .kzb drawn just as it is, with nothing of the customizer's choices; gives back what shows another of its pages
//   audisProgram: the car drawn by the programs that are in the car's own file (Materials/.../Vertex Shader, Fragment Shader). The MMI has
//   them compiled; their text is GLSL for OpenGL ES 2, which a browser understands as it is
import { materials, reflections } from '../web/js/build.js';
import { carPicture, multiplied } from '../web/js/carpics.js';
import { CarFile } from '../web/js/kzb.js';
import { MODELS } from '../web/js/models.js';
import { carPages } from '../web/js/pages.js';

export function fileView(q, bytes, id, pageId) {
  const car = new CarFile(bytes, MODELS[id]), { gl } = q, at = car.image('ATLAS').img, pages = carPages(car);
  const show = (which) => { const page = pages.find((p) => p.id === which); if (page) q.setPage(page, page.overlays.map(({ img: name, x, y, turn, scale }) => ({ x, y, turn, scale, img: car.image(name).img }))); };
  q.look.materials = null;
  for (const m of ['Exterior', 'Glas', 'Interior', 'Tires']) q.setMesh(m, car.mesh(m));
  if (q.painted) gl.deleteFramebuffer(q.painted);
  gl.deleteTexture(q.tex.bw); q.painted = null; delete q.tex.bw;
  q.texture2d('bw', at.width, at.height, at.channels > 2 ? 'RGB' : 'R', at.data);
  show(pageId);
  q.setLook({ materials: materials(car, null), ...reflections(car, null), driveRefl: car.driveReflections(), horizon: car.image('Gridtexture/horizon_new.png').img, dy: car.rideHeight() });
  return show;
}

/** what a view shows, w x h: once drawn by the preview's program for the car and once by Audi's: [pixels, pixels, where the reflections of body
 *  and glass are looked up from] */
export function audisProgram(q, carBytes, id, view, w, h) {
  const car = new CarFile(carBytes, MODELS[id]), { gl } = q, mine = q.car.p;
  const text = (name) => { const [o, n] = car.entry(name); return new TextDecoder().decode(car.buf.subarray(o + 4, o + 4 + n)).replace(/\0+$/, ''); };
  const program = (mat) => {
    const p = gl.createProgram();
    for (const [type, n] of [[gl.VERTEX_SHADER, 'Vertex Shader'], [gl.FRAGMENT_SHADER, 'Fragment Shader']]) {
      const s = gl.createShader(type);
      // the MMI loads its pictures upside down, the preview does not
      gl.shaderSource(s, text(`/Materials/${mat}/${n}`).replace(/vTexCoord\s*=\s*kzTextureCoordinate0;/, 'vTexCoord = vec2(kzTextureCoordinate0.x, 1.0 - kzTextureCoordinate0.y);'));
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${mat} ${n}: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    ['kzPosition', 'kzNormal', 'kzTextureCoordinate0'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  const body = program('car_cubeMapShader'), glass = program('GlassShader'), flat = program('car_surfaceShader'), vao = gl.createVertexArray();
  const value = (n) => gl.getUniform(mine, gl.getUniformLocation(mine, n)), four = (v) => [...v, 1];
  const shot = () => {
    const x = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
    q.viewName = view; q.snapshot(x, 0, 0, w, h);
    return x.getImageData(0, 0, w, h).data;
  };
  const first = shot(), points = {};
  // the preview draws as always, but every list of triangles goes to Audi's program, with the values that the preview has set
  gl.drawElements = (...draw) => {
    const real = Object.getPrototypeOf(gl).drawElements;
    if (gl.getParameter(gl.CURRENT_PROGRAM) !== mine) { real.apply(gl, draw); return; }
    const mode = value('uMode'), p = mode === 4 ? glass : mode === 2 || mode === 3 ? flat : body, V = value('uViewProj'), M = value('uModel'), N = value('uNrm'), all = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) all[4 * c + r] += V[4 * k + r] * M[4 * c + k];
    const each = (n) => [0, 1].map((i) => value(`${n}[${i}]`)), att = each('uLAtt');
    const set = {
      uniformMatrix4fv: { kzProjectionCameraWorldMatrix: all, kzWorldMatrix: M, kzNormalMatrix: [N[0], N[1], N[2], 0, N[3], N[4], N[5], 0, N[6], N[7], N[8], 0, 0, 0, 0, 1] },
      uniform3fv: { kzCameraPosition: value('uEye'), ReflectionAdjustment: value('uRA'), GlassReflectionAdjustment: value('uRA'), PointLightPosition: each('uLPos').flatMap((v) => [...v]), PointLightAttenuation: att.flatMap((v) => [v, 0, 0]) },
      uniform4fv: { PointLightColor: each('uLCol').flatMap(four), Ambient: four(value('uAmb')), Diffuse: four(value('uDif')), SpecularColor: four(value('uSpec')), CubemapColor: four(value('uCubeCol')) },
      uniform1f: { SpecularExponent: value('uExp'), BlendIntensity: value('uBlend'), lightConstant0: att[0], lightConstant1: att[1] },
      uniform1i: { Texture: mode === 1 || mode === 3 ? 1 : 0, TextureCube: value('uWindow') ? 3 : 2 },
    };
    const from = [...value('uRA')].map((v) => Math.round(v * 1000) / 1000).join(' ');
    if (mode === 4) points.glass = from; else if (from !== '0 0 0') points.body = from;          // the wheels have none
    const was = gl.getParameter(gl.VERTEX_ARRAY_BINDING), corners = gl.getVertexAttrib(gl.getAttribLocation(mine, 'aPos'), gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING), list = gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING);
    gl.useProgram(p); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, corners); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, list);
    [[3, 0], [3, 12], [2, 24]].forEach(([n, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, off); });
    for (const [how, values] of Object.entries(set)) for (const [n, v] of Object.entries(values)) {
      const at = gl.getUniformLocation(p, n);
      if (at) { if (how === 'uniformMatrix4fv') gl[how](at, false, v); else gl[how](at, v); }
    }
    real.apply(gl, draw);
    gl.useProgram(mine); gl.bindVertexArray(was);
  };
  try { return [first, shot(), points]; } finally { delete gl.drawElements; for (const p of [body, glass, flat]) gl.deleteProgram(p); gl.deleteVertexArray(vao); }
}

/** pictures of the other screens (pictures() in build.js), taken by two cameras: by name, how far apart they are where there is something in them */
export function pictures(list, cameras, model, opts) {
  return Object.fromEntries(list.map((p) => {
    const ch = p.img.channels, rgba = cameras.map((c) => carPicture(c, model, p, opts.blackOptic)), on = [[], []];
    for (let i = 0; i < p.img.width * p.img.height; i++) {
      const alpha = rgba.map((d) => (ch === 4 && !multiplied(p.img) ? d[4 * i + 3] / 255 : 1));
      if (alpha[0] || alpha[1]) rgba.forEach((d, k) => on[k].push(...[0, 1, 2].map((c) => d[ch * i + c] * alpha[k]), 0));          // on black, as in the MMI
    }
    return ['picture ' + p.id, compare(...on, 24)];
  }));
}

/** two pictures: how far apart on average, and the share of pixels that differ by more than `much` (0..255) */
export function compare(a, b, much) {
  let sum = 0, over = 0;
  for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); sum += d; if (d > much) over++; }
  return { mean: (4 * sum) / a.length, over: (4 * over) / a.length };
}
