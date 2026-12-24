/* سُفرة — stylised 3D dish viewer. WebGL, no libraries, loaded on demand. */

const VS = `
attribute vec3 aPos;
attribute vec3 aNrm;
uniform mat4 uMVP;
uniform mat4 uModel;
uniform mat3 uNM;
varying vec3 vN;
varying vec3 vW;
void main() {
  vN = normalize(uNM * aNrm);
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const FS = `
precision mediump float;
varying vec3 vN;
varying vec3 vW;
uniform vec3 uColor;
uniform vec3 uCam;
uniform float uSpec;
uniform float uShine;
uniform float uAlpha;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  vec3 L1 = normalize(vec3(0.45, 0.85, 0.55));
  vec3 L2 = normalize(vec3(-0.7, 0.35, 0.4));
  float kd = max(dot(N, L1), 0.0);
  float fd = max(dot(N, L2), 0.0);
  vec3 H = normalize(L1 + V);
  float spec = pow(max(dot(N, H), 0.0), uShine) * uSpec;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.16;
  float ao = 0.82 + 0.18 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = uColor * (0.30 + 0.80 * kd + 0.26 * fd) * ao + vec3(spec) + vec3(rim);
  gl_FragColor = vec4(col, uAlpha);
}`;

const TVS = `
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec2 aUV;
attribute float aR;
uniform mat4 uMVP;
uniform mat4 uModel;
uniform mat3 uNM;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUV;
varying float vR;
void main() {
  vN = normalize(uNM * aNrm);
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  vUV = aUV;
  vR = aR;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const TFS = `
precision mediump float;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUV;
varying float vR;
uniform sampler2D uTex;
uniform vec3 uCam;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  vec3 L1 = normalize(vec3(0.34, 0.92, 0.48));
  vec3 L2 = normalize(vec3(-0.66, 0.30, 0.42));
  float kd = max(dot(N, L1), 0.0);
  float fd = max(dot(N, L2), 0.0);
  vec3 H = normalize(L1 + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0) * 0.20;
  vec3 base = texture2D(uTex, vUV).rgb;
  float ao = 0.74 + 0.26 * clamp(N.y, 0.0, 1.0);
  float edge = smoothstep(1.0, 0.82, vR);
  vec3 col = base * (0.40 + 0.74 * kd + 0.20 * fd) * ao + vec3(spec);
  gl_FragColor = vec4(col, edge);
}`;

/* ---------------------------------------------------------------- mat4 */
const M = {
  ident: () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]),
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  },
  persp(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect,0,0,0, 0,f,0,0, 0,0,(far + near) * nf,-1, 0,0,2 * far * near * nf,0]);
  },
  lookAt(eye, at, up) {
    let zx = eye[0] - at[0], zy = eye[1] - at[1], zz = eye[2] - at[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1
    ]);
  },
  trs(p, r, s) {
    const cx = Math.cos(r[0]), sx = Math.sin(r[0]);
    const cy = Math.cos(r[1]), sy = Math.sin(r[1]);
    const cz = Math.cos(r[2]), sz = Math.sin(r[2]);
    // R = Ry * Rx * Rz
    const m00 = cy * cz + sy * sx * sz, m01 = -cy * sz + sy * sx * cz, m02 = sy * cx;
    const m10 = cx * sz, m11 = cx * cz, m12 = -sx;
    const m20 = -sy * cz + cy * sx * sz, m21 = sy * sz + cy * sx * cz, m22 = cy * cx;
    return new Float32Array([
      m00 * s[0], m10 * s[0], m20 * s[0], 0,
      m01 * s[1], m11 * s[1], m21 * s[1], 0,
      m02 * s[2], m12 * s[2], m22 * s[2], 0,
      p[0], p[1], p[2], 1
    ]);
  },
  normalMat(m) {
    // upper 3x3, inverse-transpose (uniform scale only used here -> fine)
    const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
    const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
    const det = a * A + b * B + c * C || 1;
    return new Float32Array([
      A / det, B / det, C / det,
      (c * h - b * i) / det, (a * i - c * g) / det, (b * g - a * h) / det,
      (b * f - c * e) / det, (c * d - a * f) / det, (a * e - b * d) / det
    ]);
  },
  apply(m, v) {
    const x = v[0], y = v[1], z = v[2];
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
      m[3] * x + m[7] * y + m[11] * z + m[15]
    ];
  }
};

/* ---------------------------------------------------------------- meshes */
function mesh(gl, positions, normals, indices) {
  const p = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
  const n = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, n);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);
  const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  return { p, n, i, count: indices.length };
}

function sphere(gl, seg = 20, ring = 14) {
  const pos = [], nrm = [], idx = [];
  for (let y = 0; y <= ring; y++) {
    const v = y / ring, phi = v * Math.PI;
    for (let x = 0; x <= seg; x++) {
      const u = x / seg, th = u * Math.PI * 2;
      const nx = Math.sin(phi) * Math.cos(th), ny = Math.cos(phi), nz = Math.sin(phi) * Math.sin(th);
      pos.push(nx, ny, nz); nrm.push(nx, ny, nz);
    }
  }
  for (let y = 0; y < ring; y++) {
    for (let x = 0; x < seg; x++) {
      const a = y * (seg + 1) + x, b = a + seg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return mesh(gl, pos, nrm, idx);
}

function box(gl) {
  const p = [], n = [], i = [];
  const faces = [
    [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
    [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
    [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
    [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
    [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
    [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]]
  ];
  faces.forEach(([nrm, verts], fi) => {
    verts.forEach(v => { p.push(v[0] * 0.5, v[1] * 0.5, v[2] * 0.5); n.push(nrm[0], nrm[1], nrm[2]); });
    const o = fi * 4;
    i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  return mesh(gl, p, n, i);
}

function cylinder(gl, seg = 24) {
  const pos = [], nrm = [], idx = [];
  for (let x = 0; x <= seg; x++) {
    const th = (x / seg) * Math.PI * 2, cx = Math.cos(th), cz = Math.sin(th);
    pos.push(cx * 0.5, 0.5, cz * 0.5); nrm.push(cx, 0, cz);
    pos.push(cx * 0.5, -0.5, cz * 0.5); nrm.push(cx, 0, cz);
  }
  for (let x = 0; x < seg; x++) {
    const a = x * 2;
    idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const top = pos.length / 3;
  pos.push(0, 0.5, 0); nrm.push(0, 1, 0);
  for (let x = 0; x <= seg; x++) {
    const th = (x / seg) * Math.PI * 2;
    pos.push(Math.cos(th) * 0.5, 0.5, Math.sin(th) * 0.5); nrm.push(0, 1, 0);
  }
  for (let x = 0; x < seg; x++) idx.push(top, top + 1 + x, top + 2 + x);
  const bot = pos.length / 3;
  pos.push(0, -0.5, 0); nrm.push(0, -1, 0);
  for (let x = 0; x <= seg; x++) {
    const th = (x / seg) * Math.PI * 2;
    pos.push(Math.cos(th) * 0.5, -0.5, Math.sin(th) * 0.5); nrm.push(0, -1, 0);
  }
  for (let x = 0; x < seg; x++) idx.push(bot, bot + 2 + x, bot + 1 + x);
  return mesh(gl, pos, nrm, idx);
}

function lathe(gl, profile, seg = 48) {
  const pos = [], nrm = [], idx = [];
  const rows = profile.length;
  const nrm2 = profile.map((p, i) => {
    const a = profile[Math.max(0, i - 1)], b = profile[Math.min(rows - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    return [dy / l, -dx / l];
  });
  for (let y = 0; y < rows; y++) {
    const [r, h] = profile[y], [nr, nh] = nrm2[y];
    for (let x = 0; x <= seg; x++) {
      const th = (x / seg) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      pos.push(r * c, h, r * s); nrm.push(nr * c, nh, nr * s);
    }
  }
  for (let y = 0; y < rows - 1; y++) {
    for (let x = 0; x < seg; x++) {
      const a = y * (seg + 1) + x, b = a + seg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return mesh(gl, pos, nrm, idx);
}

function torus(gl, R = 0.35, r = 0.12, seg = 32, tube = 14) {
  const pos = [], nrm = [], idx = [];
  for (let y = 0; y <= tube; y++) {
    const v = (y / tube) * Math.PI * 2;
    for (let x = 0; x <= seg; x++) {
      const u = (x / seg) * Math.PI * 2;
      const cx = Math.cos(u) * R, cz = Math.sin(u) * R;
      const nx = Math.cos(u) * Math.cos(v), ny = Math.sin(v), nz = Math.sin(u) * Math.cos(v);
      pos.push(cx + nx * r, ny * r, cz + nz * r);
      nrm.push(nx, ny, nz);
    }
  }
  for (let y = 0; y < tube; y++) {
    for (let x = 0; x < seg; x++) {
      const a = y * (seg + 1) + x, b = a + seg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return mesh(gl, pos, nrm, idx);
}

/* ---------------------------------------------------------------- scenes */
/* shallow food mound, UV-mapped onto the dish photo so real food shows in 3D */
function domeMesh(gl, seg, rings, crop) {
  seg = seg || 72; rings = rings || 30;
  const K = crop || 0.44;
  const pos = [], nrm = [], uv = [], rr = [], idx = [];
  const aspect = 615 / 820;
  const H = 0.34;
  for (let y = 0; y <= rings; y++) {
    const r = y / rings;
    const hy = H * Math.pow(Math.cos(r * Math.PI * 0.5), 1.15);
    const slope = H * 1.15 * Math.pow(Math.max(0, Math.cos(r * Math.PI * 0.5)), 0.15) * (Math.PI * 0.5);
    for (let x = 0; x <= seg; x++) {
      const th = (x / seg) * Math.PI * 2;
      const cx = Math.cos(th) * r, cz = Math.sin(th) * r;
      pos.push(cx, hy, cz);
      const d = Math.max(0.0001, r);
      const nx = cx * slope / d, nz = cz * slope / d;
      const l = Math.hypot(nx, 1, nz) || 1;
      nrm.push(nx / l, 1 / l, nz / l);
      uv.push(0.5 + cx * K * aspect, 0.5 + cz * K);
      rr.push(r);
      if (y < rings && x < seg) {
        const a = y * (seg + 1) + x, b = a + seg + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const p = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
  const n = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, n); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(nrm), gl.STATIC_DRAW);
  const t = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, t); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
  const rb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, rb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rr), gl.STATIC_DRAW);
  const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  return { p: p, n: n, uv: t, r: rb, i: i, count: idx.length };
}

/* tall glass, dish photo wrapped mirrored around it (drinks) */
function cupMesh(gl, seg, rings) {
  seg = seg || 72; rings = rings || 24;
  const pos = [], nrm = [], uv = [], idx = [];
  for (let y = 0; y <= rings; y++) {
    const t = y / rings;
    for (let x = 0; x <= seg; x++) {
      const th = (x / seg) * Math.PI * 2;
      const sx = Math.sin(th), cz = Math.cos(th);
      pos.push(sx * (0.9 + 0.1 * t), t, cz * (0.9 + 0.1 * t));
      nrm.push(sx, 0.06, cz);
      uv.push(0.5 + 0.40 * sx, 1 - t);
      if (y < rings && x < seg) {
        const a = y * (seg + 1) + x, b = a + seg + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const p = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
  const n = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, n); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(nrm), gl.STATIC_DRAW);
  const t2 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, t2); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
  const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  return { p: p, n: n, uv: t2, i: i, count: idx.length };
}

const C = {
  meat: [0.66, 0.31, 0.19],
  meatDark: [0.52, 0.22, 0.12],
  chicken: [0.86, 0.68, 0.42],
  bread: [0.89, 0.77, 0.53],
  cream: [0.96, 0.92, 0.82],
  green: [0.40, 0.47, 0.27],
  greenLt: [0.58, 0.65, 0.40],
  red: [0.62, 0.20, 0.24],
  orange: [0.85, 0.56, 0.18],
  gold: [0.72, 0.57, 0.28],
  white: [0.98, 0.97, 0.93],
  brown: [0.42, 0.26, 0.15],
  pink: [0.88, 0.55, 0.45],
  ceramic: [0.97, 0.95, 0.89]
};

const PLATE = [[0, 0], [0.95, 0], [1.0, 0.035], [1.03, 0.12], [1.06, 0.20], [1.05, 0.235], [1.0, 0.235], [0.97, 0.18], [0.95, 0.09], [0.9, 0.06], [0, 0.06]];
const BOWL = [[0, 0], [0.55, 0], [0.6, 0.04], [0.72, 0.3], [0.78, 0.42], [0.75, 0.44], [0.66, 0.34], [0.5, 0.12], [0, 0.1]];
const GLASS = [[0, 0], [0.34, 0], [0.34, 0.02], [0.42, 0.95], [0.42, 1.0], [0.38, 1.0], [0.38, 0.95], [0.3, 0.06], [0, 0.06]];

function ring(n, radius, y, fn) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4;
    out.push(fn(Math.cos(a) * radius, y, Math.sin(a) * radius, a, i));
  }
  return out;
}

const SCENES = {
  mixed: () => [
    { m: 'cyl', c: [0.80, 0.74, 0.60], p: [0, 0.30, 0.18], r: [0, 0, Math.PI / 2], s: [0.045, 1.7, 0.045] },
    ...[-0.62, -0.24, 0.14, 0.52].map((x, i) => ({ m: 'sphere', c: i % 2 ? C.chicken : C.meat, p: [x, 0.32, 0.18], s: [0.25, 0.21, 0.23] })),
    { m: 'cyl', c: [0.80, 0.74, 0.60], p: [0, 0.30, -0.30], r: [0, 0, Math.PI / 2], s: [0.045, 1.6, 0.045] },
    ...[-0.55, -0.16, 0.24, 0.6].map(x => ({ m: 'sphere', c: C.meatDark, p: [x, 0.32, -0.30], s: [0.26, 0.19, 0.23] })),
    { m: 'sphere', c: C.meat, p: [0.1, 0.22, 0.66], s: [0.46, 0.16, 0.2], r: [0, 0.5, 0] },
    { m: 'sphere', c: C.green, p: [-0.66, 0.2, 0.5], s: [0.14, 0.08, 0.12] },
    { m: 'sphere', c: C.gold, p: [0.66, 0.2, 0.52], s: [0.11, 0.08, 0.11] },
    { m: 'sphere', c: C.cream, p: [-0.7, 0.2, -0.5], s: [0.16, 0.06, 0.1], r: [0, 0.4, 0] }
  ],
  kofta: () => [
    ...[0, 1, 2].map(i => ({ m: 'sphere', c: C.meat, p: [-0.25 + i * 0.05, 0.22, -0.5 + i * 0.5], r: [0, 0.5 + i * 0.2, 0], s: [0.85, 0.28, 0.34] })),
    ...[-0.62, -0.28, 0.1, 0.44, 0.72].map((z, i) => ({ m: 'sphere', c: C.greenLt, p: [0.5 - (i % 2) * 0.12, 0.2, z], s: [0.09, 0.06, 0.09] })),
    { m: 'sphere', c: C.cream, p: [0.72, 0.2, -0.12], s: [0.16, 0.05, 0.1], r: [0, 0.6, 0] },
    { m: 'sphere', c: C.cream, p: [0.66, 0.2, 0.28], s: [0.14, 0.05, 0.09], r: [0, -0.4, 0] }
  ],
  tawook: () => [
    { m: 'cyl', c: [0.8, 0.74, 0.6], p: [0, 0.2, 0], r: [0, 0, Math.PI / 2], s: [0.05, 1.7, 0.05] },
    ...[-0.55, -0.18, 0.2, 0.58].map((x, i) => ({ m: 'sphere', c: i % 2 ? C.chicken : C.green, p: [x, 0.24, 0], s: [0.26, 0.22, 0.24] })),
    { m: 'sphere', c: C.cream, p: [0.2, 0.3, 0.5], s: [0.14, 0.1, 0.14] }
  ],
  ribs: () => [0, 1, 2].map(i => ({ m: 'sphere', c: C.meatDark, p: [-0.3 + i * 0.12, 0.22, -0.5 + i * 0.5], r: [0, 0.4, 0], s: [0.8, 0.3, 0.32] })),
  liver: () => [
    ...ring(6, 0.42, 0.2, (x, y, z, a, i) => ({ m: 'box', c: i % 2 ? C.meat : C.meatDark, p: [x, y, z], r: [0.2, a, 0.1], s: [0.28, 0.22, 0.28] })),
    { m: 'sphere', c: C.green, p: [0.1, 0.34, 0.66], s: [0.16, 0.1, 0.14] }
  ],
  chicken: () => [
    { m: 'sphere', c: C.meat, p: [-0.1, 0.28, 0], s: [0.9, 0.42, 0.62], r: [0, 0.4, 0] },
    { m: 'cyl', c: C.cream, p: [0.6, 0.22, 0.2], r: [0, 0, 0.5], s: [0.14, 0.6, 0.14] },
    { m: 'sphere', c: C.green, p: [-0.55, 0.3, 0.45], s: [0.18, 0.1, 0.16] }
  ],
  hummus: () => [
    { m: 'bowl', c: [0.93, 0.89, 0.78], p: [0, 0, 0], s: [1, 0.9, 1] },
    { m: 'sphere', c: [0.95, 0.9, 0.74], p: [0, 0.12, 0], s: [0.66, 0.1, 0.66] },
    { m: 'torus', c: [0.78, 0.62, 0.28], p: [0, 0.16, 0], r: [Math.PI / 2, 0, 0], s: [0.42, 0.42, 0.42] },
    ...ring(3, 0.2, 0.2, (x, y, z) => ({ m: 'sphere', c: C.bread, p: [x, y, z], s: [0.12, 0.09, 0.12] }))
  ],
  babaghanoush: () => [
    { m: 'bowl', c: [0.93, 0.89, 0.78], p: [0, 0, 0], s: [1, 0.9, 1] },
    { m: 'sphere', c: [0.87, 0.79, 0.62], p: [0, 0.12, 0], s: [0.64, 0.1, 0.64] },
    ...ring(4, 0.22, 0.19, (x, y, z) => ({ m: 'sphere', c: C.red, p: [x, y, z], s: [0.09, 0.09, 0.09] })),
    { m: 'sphere', c: C.green, p: [0.1, 0.2, 0.3], s: [0.14, 0.06, 0.1] }
  ],
  salad: () => [
    { m: 'bowl', c: [0.93, 0.89, 0.78], p: [0, 0, 0], s: [1, 0.9, 1] },
    ...ring(9, 0.32, 0.2, (x, y, z, a, i) => ({ m: 'box', c: [C.green, C.red, C.greenLt][i % 3], p: [x, y + (i % 2) * 0.08, z], r: [0.2, a, 0.15], s: [0.24, 0.2, 0.24] }))
  ],
  warakenab: () => [
    ...[-0.4, 0.05, 0.5].map((z, i) => ({ m: 'cyl', c: C.green, p: [-0.2 + i * 0.08, 0.2, z], r: [0, 0, Math.PI / 2], s: [0.26, 0.85, 0.26] })),
    { m: 'sphere', c: C.orange, p: [0.6, 0.24, 0.4], s: [0.2, 0.12, 0.16] }
  ],
  tahini: () => [
    { m: 'bowl', c: [0.93, 0.89, 0.78], p: [0, 0, 0], s: [0.9, 0.85, 0.9] },
    { m: 'sphere', c: [0.9, 0.84, 0.68], p: [0, 0.1, 0], s: [0.56, 0.09, 0.56] },
    { m: 'torus', c: [0.8, 0.65, 0.32], p: [0, 0.13, 0], r: [Math.PI / 2, 0, 0], s: [0.34, 0.34, 0.34] }
  ],
  pickles: () => [
    { m: 'bowl', c: [0.93, 0.89, 0.78], p: [0, 0, 0], s: [0.9, 0.85, 0.9] },
    ...ring(6, 0.3, 0.18, (x, y, z, a, i) => ({ m: 'sphere', c: C.greenLt, p: [x, y, z], r: [0.4, a, 0.3], s: [0.3, 0.14, 0.16] }))
  ],
  tagine: () => [
    { m: 'bowl', c: [0.80, 0.68, 0.52], p: [0, 0, 0], s: [1.15, 1.0, 1.15] },
    { m: 'sphere', c: [0.72, 0.34, 0.20], p: [0, 0.13, 0], s: [0.78, 0.12, 0.78] },
    ...ring(4, 0.28, 0.2, (x, y, z) => ({ m: 'cyl', c: C.bread, p: [x, y, z], s: [0.34, 0.14, 0.34] })),
    { m: 'box', c: C.meat, p: [0.05, 0.26, -0.1], r: [0.2, 0.4, 0], s: [0.3, 0.24, 0.3] }
  ],
  kabsa: () => [
    { m: 'sphere', c: C.bread, p: [0, 0.16, 0], s: [1.1, 0.34, 1.1] },
    { m: 'sphere', c: C.meat, p: [-0.12, 0.34, 0.05], s: [0.6, 0.36, 0.5], r: [0, 0.5, 0] },
    ...ring(5, 0.4, 0.28, (x, y, z) => ({ m: 'sphere', c: C.cream, p: [x, y, z], s: [0.13, 0.08, 0.18] }))
  ],
  fatta: () => [
    { m: 'bowl', c: [0.93, 0.89, 0.78], p: [0, 0, 0], s: [1.05, 0.95, 1.05] },
    { m: 'sphere', c: C.cream, p: [0, 0.14, 0], s: [0.8, 0.14, 0.8] },
    ...ring(4, 0.3, 0.2, (x, y, z, a, i) => ({ m: 'box', c: i % 2 ? C.bread : C.meat, p: [x, y, z], r: [0.3, a, 0.2], s: [0.3, 0.22, 0.3] }))
  ],
  bechamel: () => [
    { m: 'sphere', c: [0.87, 0.74, 0.46], p: [0, 0.16, 0], s: [1.25, 0.3, 0.95] },
    { m: 'sphere', c: [0.93, 0.84, 0.62], p: [0, 0.26, 0], s: [1.05, 0.22, 0.78] },
    ...[-0.4, 0, 0.4].map(x => ({ m: 'cyl', c: [0.78, 0.58, 0.26], p: [x, 0.36, 0], r: [Math.PI / 2, 0, 0], s: [0.08, 0.6, 0.08] }))
  ],
  rice: () => [
    { m: 'sphere', c: C.bread, p: [0, 0.18, 0], s: [1.15, 0.4, 1.15] },
    ...ring(6, 0.42, 0.3, (x, y, z) => ({ m: 'sphere', c: C.cream, p: [x, y, z], s: [0.15, 0.07, 0.1] })),
    { m: 'cyl', c: C.brown, p: [0.2, 0.34, 0.3], r: [0.5, 0.3, 0], s: [0.06, 0.4, 0.06] }
  ],
  mahshi: () => [
    ...[-0.45, 0, 0.45].map((z, i) => ({ m: 'cyl', c: C.green, p: [-0.15 + i * 0.06, 0.2, z], r: [0, 0, Math.PI / 2], s: [0.24, 0.9, 0.24] })),
    { m: 'sphere', c: [0.72, 0.30, 0.20], p: [0, 0.1, 0], s: [0.9, 0.06, 0.9] }
  ],
  lemonmint: () => [
    { m: 'glass', c: [0.90, 0.85, 0.60], p: [0, 0, 0], s: [1, 1, 1] },
    { m: 'sphere', c: C.green, p: [0.28, 1.02, 0.1], s: [0.24, 0.1, 0.2] },
    { m: 'cyl', c: C.gold, p: [0.12, 0.95, -0.1], r: [0.2, 0, 0.3], s: [0.05, 0.7, 0.05] }
  ],
  hibiscus: () => [
    { m: 'glass', c: [0.55, 0.12, 0.18], p: [0, 0, 0], s: [1, 1, 1] },
    { m: 'sphere', c: [0.7, 0.25, 0.3], p: [0.15, 0.9, 0.1], s: [0.16, 0.1, 0.16] }
  ],
  mango: () => [
    { m: 'glass', c: [0.90, 0.66, 0.20], p: [0, 0, 0], s: [1, 1, 1] },
    { m: 'sphere', c: C.orange, p: [0.3, 1.02, 0.05], s: [0.2, 0.14, 0.2] }
  ],
  coffee: () => [
    { m: 'cyl', c: [0.97, 0.95, 0.90], p: [0, 0.22, 0], s: [0.62, 0.44, 0.62] },
    { m: 'cyl', c: [0.35, 0.20, 0.11], p: [0, 0.45, 0], s: [0.5, 0.04, 0.5] },
    { m: 'cyl', c: [0.90, 0.86, 0.76], p: [0, 0.04, 0], s: [1.2, 0.05, 1.2] }
  ],
  tea: () => [
    { m: 'glass', c: [0.62, 0.33, 0.12], p: [0, 0, 0], s: [0.92, 0.85, 0.92] },
    { m: 'sphere', c: C.green, p: [0.24, 0.86, 0.06], s: [0.22, 0.08, 0.18] }
  ],
  tamarhindi: () => [
    { m: 'glass', c: [0.42, 0.24, 0.13], p: [0, 0, 0], s: [1, 1, 1] },
    { m: 'box', c: C.cream, p: [0.1, 0.92, 0.05], r: [0.3, 0.4, 0.2], s: [0.18, 0.18, 0.18] }
  ],
  omali: () => [
    { m: 'bowl', c: [0.85, 0.74, 0.52], p: [0, 0, 0], s: [1.1, 0.9, 1.1] },
    { m: 'sphere', c: [0.95, 0.87, 0.68], p: [0, 0.12, 0], s: [0.78, 0.12, 0.78] },
    ...ring(5, 0.3, 0.2, (x, y, z, a, i) => ({ m: 'box', c: i % 2 ? C.bread : C.brown, p: [x, y, z], r: [0.2, a, 0.1], s: [0.24, 0.14, 0.24] }))
  ],
  konafa: () => [
    { m: 'sphere', c: [0.85, 0.66, 0.34], p: [0, 0.18, 0], s: [1.1, 0.3, 1.1] },
    ...ring(6, 0.34, 0.28, (x, y, z, a, i) => ({ m: 'sphere', c: i % 2 ? C.orange : [0.80, 0.55, 0.20], p: [x, y, z], s: [0.2, 0.14, 0.18] })),
    { m: 'sphere', c: C.cream, p: [0, 0.3, 0], s: [0.36, 0.12, 0.36] }
  ],
  basbousa: () => [
    ...ring(5, 0.4, 0.2, (x, y, z, a) => ({ m: 'box', c: [0.80, 0.62, 0.32], p: [x, y, z], r: [0, a, 0.1], s: [0.34, 0.2, 0.34] })),
    ...ring(3, 0.18, 0.34, (x, y, z) => ({ m: 'sphere', c: C.greenLt, p: [x, y, z], s: [0.08, 0.05, 0.08] }))
  ],
  rizbelaban: () => [
    { m: 'cyl', c: [0.98, 0.96, 0.90], p: [0, 0.3, 0], s: [0.62, 0.6, 0.62] },
    { m: 'cyl', c: [0.99, 0.98, 0.95], p: [0, 0.6, 0], s: [0.58, 0.03, 0.58] },
    ...ring(3, 0.16, 0.64, (x, y, z) => ({ m: 'sphere', c: C.greenLt, p: [x, y, z], s: [0.08, 0.05, 0.08] }))
  ]
};

/* ---------------------------------------------------------------- viewer */
export function mount(opts) {
  const { canvas, stage, labelsHost, scene, labels, onAngle } = opts;
  const gl = canvas.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: false, powerPreference: "high-performance" });
  if (!gl) return null;

  const prog = (() => {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(([t, src]) => {
      const s = gl.createShader(t);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    return p;
  })();

  const loc = {
    aPos: gl.getAttribLocation(prog, "aPos"),
    aNrm: gl.getAttribLocation(prog, "aNrm"),
    uMVP: gl.getUniformLocation(prog, "uMVP"),
    uModel: gl.getUniformLocation(prog, "uModel"),
    uNM: gl.getUniformLocation(prog, "uNM"),
    uColor: gl.getUniformLocation(prog, "uColor"),
    uCam: gl.getUniformLocation(prog, "uCam"),
    uSpec: gl.getUniformLocation(prog, "uSpec"),
    uShine: gl.getUniformLocation(prog, "uShine"),
    uAlpha: gl.getUniformLocation(prog, "uAlpha")
  };

  const tprog = (() => {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, TVS], [gl.FRAGMENT_SHADER, TFS]].forEach(([t, src]) => {
      const sh = gl.createShader(t);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  })();
  const tloc = {
    aPos: gl.getAttribLocation(tprog, "aPos"),
    aNrm: gl.getAttribLocation(tprog, "aNrm"),
    aUV: gl.getAttribLocation(tprog, "aUV"),
    aR: gl.getAttribLocation(tprog, "aR"),
    uMVP: gl.getUniformLocation(tprog, "uMVP"),
    uModel: gl.getUniformLocation(tprog, "uModel"),
    uNM: gl.getUniformLocation(tprog, "uNM"),
    uCam: gl.getUniformLocation(tprog, "uCam"),
    uTex: gl.getUniformLocation(tprog, "uTex")
  };

  const zeroR = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, zeroR); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(4096), gl.STATIC_DRAW);

  const meshes = { sphere: sphere(gl), box: box(gl), cyl: cylinder(gl), torus: torus(gl), rim: torus(gl, 1.05, 0.01, 72, 8), plate: lathe(gl, PLATE), bowl: lathe(gl, BOWL), glass: lathe(gl, GLASS), dome: domeMesh(gl), domeTight: domeMesh(gl, 72, 30, 0.31), cup: cupMesh(gl) };

  const items = (SCENES[scene] || SCENES.mixed)().map(it => ({
    m: it.m,
    mesh: meshes[it.m] || meshes.sphere,
    color: it.c || C.cream,
    p: it.p || [0, 0, 0],
    r: it.r || [0, 0, 0],
    s: it.s || [1, 1, 1],
    spec: it.m === "glass" ? 0.9 : 0.35,
    shine: it.m === "glass" ? 90 : 34
  }));

  // a real glass: translucent shell drawn last, drink inside it
  const glassItems = items.filter(it => it.m === "glass");
  if (glassItems.length) {
    const rest = items.filter(it => it.m !== "glass");
    glassItems.forEach(g => {
      const sc = g.s;
      rest.unshift({
        m: "cyl", mesh: meshes.cyl, color: [g.color[0] * 0.82, g.color[1] * 0.8, g.color[2] * 0.78],
        p: [g.p[0], g.p[1] + 0.36 * sc[1], g.p[2]], r: [0, 0, 0],
        s: [0.68 * sc[0], 0.62 * sc[1], 0.68 * sc[2]], spec: 0.45, shine: 55
      });
      g.alpha = 0.62; g.spec = 0.95; g.shine = 96;
    });
    items.length = 0;
    rest.concat(glassItems).forEach(i => items.push(i));
  }

  const hasPlate = !["lemonmint", "hibiscus", "mango", "tea", "tamarhindi", "coffee"].includes(scene);
  if (hasPlate) {
    items.push({ mesh: meshes.sphere, color: [0.09, 0.08, 0.06], p: [0, -0.03, 0], r: [0, 0, 0], s: [3.4, 0.02, 3.4], spec: 0, shine: 1, alpha: 0.15 });
    items.unshift({ mesh: meshes.plate, color: C.ceramic, p: [0, 0, 0], r: [0, 0, 0], s: [1.5, 1.5, 1.5], spec: 0.55, shine: 70 });
  } else {
    items.push({ mesh: meshes.sphere, color: [0.09, 0.08, 0.06], p: [0, -0.03, 0], r: [0, 0, 0], s: [3.4, 0.02, 3.4], spec: 0, shine: 1, alpha: 0.15 });

  }

  // the dish photo, mapped onto the food mound
  const tex = gl.createTexture();
  let texReady = false;
  if (opts.photo && hasPlate) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      texReady = true;
    };
    img.onerror = () => { texReady = false; };
    img.src = opts.photo;
  }

  // when a real photo is mapped onto the dish, the photo carries the food:
  // keep the plate and its contact shadow, drop the stylised primitives
  const photoMode = !!(opts.photo && hasPlate);
  if (photoMode) {
    const keep = items.filter(it => it.mesh === meshes.plate || it.mesh === meshes.cyl || (it.alpha !== undefined && it.alpha < 0.3));
    items.length = 0;
    keep.forEach(it => items.push(it));
  }

  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.clearColor(0, 0, 0, 0);

  const eye = [0, 2.55, 5.35];
  const target = [0, 0.22, 0];
  const state = { ry: -0.5, rx: 0.34, vy: 0, vx: 0, dragging: false, lastT: 0, idle: 0, running: true };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  const proj = M.persp(0.62, 1, 0.1, 40);
  const view = M.lookAt(eye, target, [0, 1, 0]);

  // label chips
  const chips = labels.map((text, i) => {
    const el = document.createElement("span");
    el.className = "ing";
    el.textContent = text;
    el.style.setProperty("--i", String(i));
    labelsHost.appendChild(el);
    return el;
  });
  const anchors = labels.map((_, i) => {
    const a = (i / labels.length) * Math.PI * 2 + 0.55;
    const r = 1.12;
    return [Math.cos(a) * r, 0.62, Math.sin(a) * r];
  });

  function frame(t) {
    if (!state.running) return;
    const dt = Math.min((t - (state.lastT || t)) / 1000, 0.05);
    state.lastT = t;

    if (!state.dragging) {
      state.ry += state.vy * dt;
      state.rx += state.vx * dt;
      state.vy *= 0.94;
      state.vx *= 0.90;
      state.idle += dt;
      if (state.idle > 2.6) state.ry += 0.22 * dt;
      state.rx = Math.max(-0.05, Math.min(0.85, state.rx));
    }

    const aspect = canvas.width / Math.max(canvas.height, 1);
    proj[0] = (1 / Math.tan(0.62 / 2)) / aspect;
    const model = M.trs([0, 0, 0], [state.rx, state.ry, 0], [1, 1, 1]);
    const vp = M.mul(proj, view);
    const mvp = M.mul(vp, model);
    const nm = M.normalMat(model);

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog);
    gl.uniformMatrix4fv(loc.uMVP, false, mvp);
    gl.uniformMatrix4fv(loc.uModel, false, model);
    gl.uniformMatrix3fv(loc.uNM, false, nm);
    gl.uniform3fv(loc.uCam, new Float32Array(eye));

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    items.forEach(it => {
      const m = M.trs(it.p, it.r, it.s);
      const full = M.mul(model, m);
      gl.uniformMatrix4fv(loc.uMVP, false, M.mul(vp, full));
      gl.uniformMatrix4fv(loc.uModel, false, full);
      gl.uniformMatrix3fv(loc.uNM, false, M.normalMat(full));
      gl.uniform3fv(loc.uColor, new Float32Array(it.color));
      gl.uniform1f(loc.uSpec, it.spec);
      gl.uniform1f(loc.uShine, it.shine);
      gl.uniform1f(loc.uAlpha, it.alpha === undefined ? 1 : it.alpha);
      gl.bindBuffer(gl.ARRAY_BUFFER, it.mesh.p);
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, it.mesh.n);
      gl.enableVertexAttribArray(loc.aNrm);
      gl.vertexAttribPointer(loc.aNrm, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, it.mesh.i);
      gl.drawElements(gl.TRIANGLES, it.mesh.count, gl.UNSIGNED_SHORT, 0);
    });

    // photo-real food mound on top of the plate
    if (false) {
      gl.useProgram(tprog);
      const dm = M.trs([0, 0.02, 0], [0, 0, 0], [0.92, 1.72, 0.92]);
      const full = M.mul(model, dm);
      gl.uniformMatrix4fv(tloc.uMVP, false, M.mul(vp, full));
      gl.uniformMatrix4fv(tloc.uModel, false, full);
      gl.uniformMatrix3fv(tloc.uNM, false, M.normalMat(full));
      gl.uniform3fv(tloc.uCam, new Float32Array(eye));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(tloc.uTex, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, meshes.cup.p);
      gl.enableVertexAttribArray(tloc.aPos);
      gl.vertexAttribPointer(tloc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, meshes.cup.n);
      gl.enableVertexAttribArray(tloc.aNrm);
      gl.vertexAttribPointer(tloc.aNrm, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, meshes.cup.uv);
      gl.enableVertexAttribArray(tloc.aUV);
      gl.vertexAttribPointer(tloc.aUV, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, zeroR);
      gl.enableVertexAttribArray(tloc.aR);
      gl.vertexAttribPointer(tloc.aR, 1, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshes.cup.i);
      gl.drawElements(gl.TRIANGLES, meshes.cup.count, gl.UNSIGNED_SHORT, 0);
      gl.disableVertexAttribArray(tloc.aUV);
      gl.disableVertexAttribArray(tloc.aR);
      gl.useProgram(prog);
    }

    if (texReady && hasPlate) {
      gl.useProgram(tprog);
      const dm = M.trs([0, 0.095, 0], [0, 0, 0], [1.24, 1.26, 1.24]);
      const full = M.mul(model, dm);
      gl.uniformMatrix4fv(tloc.uMVP, false, M.mul(vp, full));
      gl.uniformMatrix4fv(tloc.uModel, false, full);
      gl.uniformMatrix3fv(tloc.uNM, false, M.normalMat(full));
      gl.uniform3fv(tloc.uCam, new Float32Array(eye));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(tloc.uTex, 0);
      const dm2 = hasPlate ? meshes.dome : meshes.domeTight;
      gl.bindBuffer(gl.ARRAY_BUFFER, dm2.p);
      gl.enableVertexAttribArray(tloc.aPos);
      gl.vertexAttribPointer(tloc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, dm2.n);
      gl.enableVertexAttribArray(tloc.aNrm);
      gl.vertexAttribPointer(tloc.aNrm, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, dm2.uv);
      gl.enableVertexAttribArray(tloc.aUV);
      gl.vertexAttribPointer(tloc.aUV, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, dm2.r);
      gl.enableVertexAttribArray(tloc.aR);
      gl.vertexAttribPointer(tloc.aR, 1, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dm2.i);
      gl.depthMask(false);
      gl.drawElements(gl.TRIANGLES, dm2.count, gl.UNSIGNED_SHORT, 0);
      gl.depthMask(true);
      gl.disableVertexAttribArray(tloc.aUV);
      gl.disableVertexAttribArray(tloc.aR);
      gl.useProgram(prog);
    }

    // labels
    const w = stage.clientWidth, h = stage.clientHeight;
    anchors.forEach((a, i) => {
      const wv = M.apply(model, a);
      const c = M.apply(view, wv);
      const clip = M.apply(proj, [c[0], c[1], c[2]]);
      const el = chips[i];
      if (!el) return;
      const behind = clip[3] <= 0;
      const sx = (clip[0] / clip[3] * 0.5 + 0.5) * w;
      const sy = (1 - (clip[1] / clip[3] * 0.5 + 0.5)) * h;
      const outX = (sx / w - 0.5) * 26, outY = (sy / h - 0.5) * 22;
      el.style.transform = `translate3d(${(sx + outX).toFixed(1)}px, ${(sy + outY).toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = behind ? "0" : String(0.55 + 0.45 * Math.max(0, 1 - Math.abs(clip[2])));
    });

    if (onAngle) onAngle(state.ry);
    requestAnimationFrame(frame);
  }

  // pointer
  let px = 0, py = 0, moved = false;
  const down = e => {
    state.dragging = true; state.idle = 0; moved = false;
    px = e.clientX; py = e.clientY;
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
  };
  const move = e => {
    if (!state.dragging) return;
    const dx = e.clientX - px, dy = e.clientY - py;
    px = e.clientX; py = e.clientY;
    if (Math.abs(dx) + Math.abs(dy) > 1) moved = true;
    state.ry += dx * 0.011;
    state.rx = Math.max(-0.05, Math.min(0.85, state.rx + dy * 0.006));
    state.vy = dx * 0.35;
    state.vx = dy * 0.12;
  };
  const up = () => { state.dragging = false; state.idle = 0; };

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", up);

  const ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(stage);
  window.addEventListener("resize", resize);

  resize();
  requestAnimationFrame(frame);

  return {
    setAngle(a) { state.ry = a; state.vy = 0; state.vx = 0; state.idle = -999; },
    getAngle() { return state.ry; },
    pause() { state.running = false; },
    destroy() {
      state.running = false;
      if (ro) ro.disconnect();
      window.removeEventListener("resize", resize);
      chips.forEach(c => c.remove());
    }
  };
}
