/**
 * Escena FRIDAY · Parte 1C («La piel se vuelve arquitectura» — Ciudad, 14 s).
 * Conservación total de la materia (420 celdas-glifo en un único InstancedMesh):
 *   0.0–2.0 s  : El ser de piel hexagonal respira (la λ escarlata vive en su piel frontal).
 *   2.0–4.0 s  : La piel se abre y cae como mapa plano de hexágonos sobre el suelo (~80 % del ancho).
 *   4.0–7.0 s  : Siete torres de alturas distintas crecen en ola desde el centro hacia los bordes.
 *   7.0–9.0 s  : Al alcanzar su altura la última torre, la λ cruza el vacío entre azoteas y
 *                despierta la red (Ventas -> Inventario -> Contabilidad + confirmación de vuelta).
 *   9.0–11.0 s : Ciudad quieta con arcos y grupos encendidos.
 *  11.0–14.0 s : Los arcos se recogen y las torres regresan al ser respirando (cierre C∞ 14 -> 0, <2 px).
 */

export const FRIDAY_DURACION = 14;
export const FRIDAY_TIEMPO_ESTATICO = 10.0;
const OMEGA_CICLO = (Math.PI * 2) / FRIDAY_DURACION;

const GLYPHS = '01λ{}<>/+=:.*AB57';
const GLYPH_LAMBDA = 2; // 'λ'

// 7 torres de alturas distintas (6, 4, 4, 5, 5, 3, 3 pisos -> total 30 pisos × 14 celdas/piso = 420)
// Cada piso: 5 frente (+Z) + 5 derecha (+X) + 4 azotea/losa (+Y) = 14 celdas
export const FRIDAY_TORRES = [
  { id: 'inventario', cx: 0.0, cz: 0.0, floors: 6, halfW: 0.34, ring: 0, grupo: 1 },
  { id: 'ventas', cx: -1.12, cz: 0.72, floors: 4, halfW: 0.3, ring: 1, grupo: 0 },
  { id: 'contabilidad', cx: 1.12, cz: 0.68, floors: 4, halfW: 0.3, ring: 1, grupo: 2 },
  { id: 'norte_o', cx: -0.92, cz: -0.78, floors: 5, halfW: 0.29, ring: 1, grupo: 1 },
  { id: 'norte_e', cx: 0.94, cz: -0.76, floors: 5, halfW: 0.29, ring: 1, grupo: 2 },
  { id: 'oeste', cx: -1.62, cz: -0.04, floors: 3, halfW: 0.26, ring: 2, grupo: 0 },
  { id: 'este', cx: 1.62, cz: -0.04, floors: 3, halfW: 0.26, ring: 2, grupo: 2 },
];

export const FRIDAY_TOTAL_GLIFOS = FRIDAY_TORRES.reduce((acc, tr) => acc + tr.floors * 14, 0); // 420

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smooth(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(x) {
  const t = clamp01(x);
  return 1 - (1 - t) * (1 - t) * (1 - t);
}

function easeInOutCubic(x) {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Evaluador determinista de fases de FRIDAY en t ∈ [0, 14].
 */
export function evaluarEstadoFriday(tRaw) {
  const t = ((tRaw % FRIDAY_DURACION) + FRIDAY_DURACION) % FRIDAY_DURACION;
  const enRegreso = t >= 11.0;
  const regreso = smooth(11.0, 14.0, t);

  // Despliegue de piel a mapa plano en el suelo (2.0–4.0 s)
  const mapaProg = enRegreso
    ? 1 - easeInOutCubic(clamp01((t - 11.6) / 2.35))
    : easeInOutCubic(clamp01((t - 2.0) / 1.9));

  // Ola de crecimiento de torres desde el centro (ring 0 -> ring 1 -> ring 2) en 4.0–7.0 s
  const crecimientoPorAnillo = [0, 1, 2].map((ring) => {
    if (enRegreso) {
      // Al regresar se repliegan primero las exteriores (ring 2 -> ring 0)
      const iniR = 11.05 + (2 - ring) * 0.22;
      return 1 - easeInOutCubic(clamp01((t - iniR) / 1.15));
    }
    const ini = 4.0 + ring * 0.55;
    const dur = 1.65;
    return easeOutCubic(clamp01((t - ini) / dur));
  });

  // Conexiones entre azoteas (7.0–9.0 s), sostenidas en 9.0–11.0 s, recogidas en 11.0–11.24 s
  const apagar = 1 - smooth(11.0, 11.24, t);
  const arco1 = smooth(6.95, 7.65, t) * apagar; // Ventas -> Inventario (salto clave sobre el vacío)
  const arco2 = smooth(7.55, 8.25, t) * apagar; // Inventario -> Contabilidad
  const arco3 = smooth(8.2, 8.95, t) * apagar;  // Confirmación Contabilidad -> Ventas

  // Encendido por grupos: 0 = Ventas, 1 = Inventario + NW, 2 = Contabilidad + NE + E
  const grupos = [
    smooth(6.85, 7.1, t) * apagar,
    smooth(7.45, 7.75, t) * apagar,
    smooth(8.05, 8.35, t) * apagar,
  ];

  // Progreso de la λ cruzando el vacío entre azoteas (7.0–9.0 s)
  const viajeProg = t < 6.95 ? 0 : t <= 9.0 ? (t - 6.95) / 2.05 : t <= 11.0 ? 1 : 0;

  const hexMix = 1 - Math.max(mapaProg, crecimientoPorAnillo[0]);

  let fase = 'respira';
  if (t >= 2.0 && t < 4.0) fase = 'mapa';
  else if (t >= 4.0 && t < 7.0) fase = 'ola_ciudad';
  else if (t >= 7.0 && t < 9.0) fase = 'conexiones';
  else if (t >= 9.0 && t < 11.0) fase = 'quietud';
  else if (t >= 11.0) fase = 'regreso';

  return {
    t,
    fase,
    enRegreso,
    regreso,
    hexMix,
    mapaProg,
    crecimientoPorAnillo,
    arcos: [arco1, arco2, arco3],
    grupos,
    viajeProg,
  };
}

function crearMaterialCeldas(THREE, atlas) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: { uAtlas: { value: atlas } },
    vertexShader: /* glsl */ `
      attribute float aGlyph;
      attribute vec3 aInk;
      attribute vec3 aBg;
      attribute float aHexMix;
      attribute float aBadge;
      varying vec2 vUv;
      varying vec2 vCellUv;
      varying vec3 vInk;
      varying vec3 vBg;
      varying float vHexMix;
      varying float vBadge;

      void main() {
        float col = mod(aGlyph, 4.0);
        float row = floor(aGlyph / 4.0);
        vCellUv = uv;
        vec2 inner = clamp((uv - 0.1) / 0.8, 0.0, 1.0);
        vUv = vec2((col + inner.x) / 4.0, 1.0 - (row + 1.0 - inner.y) / 4.0);
        vInk = aInk;
        vBg = aBg;
        vHexMix = aHexMix;
        vBadge = aBadge;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying vec2 vCellUv;
      varying vec3 vInk;
      varying vec3 vBg;
      varying float vHexMix;
      varying float vBadge;

      float sdHex(vec2 p, float r) {
        const vec3 k = vec3(-0.8660254, 0.5, 0.57735027);
        p = abs(p);
        p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
        p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
        return length(p) * sign(p.y);
      }

      void main() {
        vec2 p = vCellUv * 2.0 - 1.0;
        float dHex = sdHex(p, 0.89);
        float dBox = max(abs(p.x), abs(p.y)) - 0.99;
        float d = mix(dBox, dHex, vHexMix);
        if (d > 0.015) discard;

        float hexEdge = smoothstep(-0.13, -0.015, dHex) * vHexMix;
        vec3 seamCol = vec3(0.439, 0.145, 0.714);
        vec3 base = mix(vBg, seamCol, hexEdge * 0.58);

        float hEdge = smoothstep(0.86, 0.98, abs(p.y)) * (1.0 - vHexMix);
        base = mix(base, vInk, hEdge * 0.14);

        float insideGlyph = step(0.1, vCellUv.x) * step(vCellUv.x, 0.9) * step(0.1, vCellUv.y) * step(vCellUv.y, 0.9);
        float mask = texture2D(uAtlas, vUv).a * insideGlyph;

        if (vBadge > 0.5) {
          float ring = smoothstep(0.08, 0.0, abs(d + 0.09));
          base = mix(base, vec3(0.82, 0.035, 0.169), ring * 0.92);
        }

        vec3 finalCol = mix(base, vInk, clamp(mask * 1.2, 0.0, 1.0));
        gl_FragColor = vec4(finalCol, 0.99);
      }
    `,
  });
}

function muestrearArco(a, b, altura, pasos) {
  const pts = [];
  for (let i = 0; i <= pasos; i++) {
    const u = i / pasos;
    const x = a[0] + (b[0] - a[0]) * u;
    const z = a[2] + (b[2] - a[2]) * u;
    const y = a[1] + (b[1] - a[1]) * u + Math.sin(u * Math.PI) * altura;
    pts.push([x, y, z]);
  }
  return pts;
}

export function construirEscenaFriday(THREE, atlas, compacto) {
  const scene = new THREE.Scene();

  // Misma cámara isométrica fija (sin zoom entre escenas)
  const halfHBase = 2.32;
  const shiftY = 0.08;
  const camera = new THREE.OrthographicCamera(-halfHBase, halfHBase, halfHBase + shiftY, -halfHBase + shiftY, 0.1, 40);
  camera.position.set(10, 8.165, 10);
  camera.lookAt(0, -0.15, 0);

  const root = new THREE.Group();
  scene.add(root);

  const groundY = -1.26;
  const floorH = 0.34;

  // Rejilla isométrica amplia (~80 % de la tarjeta)
  const gridPts = [];
  for (let gx = -5; gx <= 5; gx++) {
    for (let gz = -5; gz <= 5; gz++) {
      if (Math.abs(gx) + Math.abs(gz) <= 7) {
        gridPts.push(gx * 0.38, groundY, gz * 0.38);
      }
    }
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
  const gridMat = new THREE.PointsMaterial({ color: 0xc8b6d6, size: compacto ? 2.4 : 3.0, sizeAttenuation: false });
  root.add(new THREE.Points(gridGeo, gridMat));

  // Tres anillos hexagonales exteriores del ser inicial
  const hexShellGroup = new THREE.Group();
  const hexShellGeos = [];
  const hexShellMats = [];
  for (let ring = 0; ring < 3; ring++) {
    const pts = [];
    const r = 1.18 + ring * 0.2;
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI * 2 + ring * 0.18;
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({
      color: ring === 0 ? 0x7025b6 : 0xd1092b,
      transparent: true,
      opacity: 0.3 - ring * 0.06,
    });
    const line = new THREE.Line(g, m);
    line.rotation.set(-0.55 + ring * 0.1, Math.PI / 4 + ring * 0.12, 0);
    hexShellGroup.add(line);
    hexShellGeos.push(g);
    hexShellMats.push(m);
  }
  const sphereCenterY = 0.16;
  hexShellGroup.position.set(0, sphereCenterY, 0);
  root.add(hexShellGroup);

  // Arcos escarlata entre azoteas: Ventas -> Inventario -> Contabilidad -> Ventas
  const topDe = (id) => {
    const tr = FRIDAY_TORRES.find((x) => x.id === id);
    return [tr.cx, groundY + tr.floors * floorH + 0.08, tr.cz];
  };
  const pVentas = topDe('ventas');
  const pInv = topDe('inventario');
  const pCont = topDe('contabilidad');

  const arcDefs = [
    { pts: muestrearArco(pVentas, pInv, 0.52, 24) },
    { pts: muestrearArco(pInv, pCont, 0.52, 24) },
    { pts: muestrearArco(pCont, pVentas, 0.42, 24) },
  ];

  const arcMeshes = arcDefs.map((def) => {
    const arr = new Float32Array(def.pts.length * 3);
    def.pts.forEach((p, k) => {
      arr[k * 3] = p[0];
      arr[k * 3 + 1] = p[1];
      arr[k * 3 + 2] = p[2];
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    if (typeof g.setDrawRange === 'function') g.setDrawRange(0, 0);
    const m = new THREE.LineBasicMaterial({ color: 0xd1092b, transparent: true, opacity: 0.92 });
    const line = new THREE.Line(g, m);
    line.visible = false;
    root.add(line);
    return { geo: g, mat: m, line, count: def.pts.length, pts: def.pts };
  });

  // Geometría única de las 420 celdas-glifo
  const total = FRIDAY_TOTAL_GLIFOS;
  const geo = new THREE.PlaneGeometry(0.145, 0.28);
  const glyphs = new Float32Array(total);
  const inks = new Float32Array(total * 3);
  const bgs = new Float32Array(total * 3);
  const hexMixes = new Float32Array(total);
  const badges = new Float32Array(total);

  const cells = [];
  let idx = 0;

  for (let tIdx = 0; tIdx < FRIDAY_TORRES.length; tIdx++) {
    const tr = FRIDAY_TORRES[tIdx];
    const stepC = (tr.halfW * 2) / 5;
    for (let fl = 0; fl < tr.floors; fl++) {
      const fy = groundY + (fl + 0.5) * floorH;
      // 1) Fachada frontal izquierda (+Z, 5 celdas)
      for (let c = 0; c < 5; c++) {
        const lx = tr.cx - tr.halfW + (c + 0.5) * stepC;
        const lz = tr.cz + tr.halfW;
        cells.push({
          idx,
          towerIdx: tIdx,
          towerId: tr.id,
          ring: tr.ring,
          grupo: tr.grupo,
          floor: fl,
          floors: tr.floors,
          face: 'front',
          bx: lx,
          by: fy,
          bz: lz,
          mx: lx,
          mz: lz,
          rx: 0,
          ry: 0,
          rz: 0,
          isLambda: false,
        });
        idx++;
      }
      // 2) Fachada frontal derecha (+X, 5 celdas)
      for (let c = 0; c < 5; c++) {
        const lx = tr.cx + tr.halfW;
        const lz = tr.cz + tr.halfW - (c + 0.5) * stepC;
        cells.push({
          idx,
          towerIdx: tIdx,
          towerId: tr.id,
          ring: tr.ring,
          grupo: tr.grupo,
          floor: fl,
          floors: tr.floors,
          face: 'right',
          bx: lx,
          by: fy,
          bz: lz,
          mx: lx,
          mz: lz,
          rx: 0,
          ry: Math.PI / 2,
          rz: 0,
          isLambda: false,
        });
        idx++;
      }
      // 3) Azotea / losa (+Y, 2×2 = 4 celdas)
      for (let rz = 0; rz < 2; rz++) {
        for (let rx = 0; rx < 2; rx++) {
          const lx = tr.cx + (rx === 0 ? -tr.halfW * 0.48 : tr.halfW * 0.48);
          const lz = tr.cz + (rz === 0 ? -tr.halfW * 0.48 : tr.halfW * 0.48);
          const ly = groundY + (fl + 1) * floorH;
          cells.push({
            idx,
            towerIdx: tIdx,
            towerId: tr.id,
            ring: tr.ring,
            grupo: tr.grupo,
            floor: fl,
            floors: tr.floors,
            face: 'roof',
            bx: lx,
            by: ly,
            bz: lz,
            mx: lx,
            mz: lz,
            rx: -Math.PI / 2,
            ry: 0,
            rz: 0,
            isLambda: false,
          });
          idx++;
        }
      }
    }
  }

  // LA λ escarlata única: celda de la azotea de Ventas (salta el vacío hacia Inventario y Contabilidad)
  const lambdaCell = cells.find((c) => c.towerId === 'ventas' && c.floor === c.floors - 1 && c.face === 'roof');
  if (lambdaCell) lambdaCell.isLambda = true;

  // Red hexagonal en la esfera (21 filas × 20 columnas = 420 exactos)
  const sphereR = 1.4;
  for (let i = 0; i < total; i++) {
    const cell = cells[i];
    const row = Math.floor(i / 20);
    const col = i % 20;
    const phi = 0.2 + ((row + 0.5) / 21) * (Math.PI - 0.4);
    const theta = ((col + (row % 2) * 0.5) / 20) * Math.PI * 2;

    if (cell.isLambda) {
      cell.sPhi = Math.PI * 0.45;
      cell.sTheta = Math.PI * 0.25;
      glyphs[i] = GLYPH_LAMBDA;
      badges[i] = 1.0;
    } else {
      cell.sPhi = phi;
      cell.sTheta = theta;
      let g = (i * 7 + 3) % GLYPHS.length;
      if (g === GLYPH_LAMBDA && i % 13 !== 0) g = (g + 1) % GLYPHS.length;
      glyphs[i] = g;
      badges[i] = 0.0;
    }
    hexMixes[i] = 1.0;
  }

  geo.setAttribute('aGlyph', new THREE.InstancedBufferAttribute(glyphs, 1));
  geo.setAttribute('aInk', new THREE.InstancedBufferAttribute(inks, 3));
  geo.setAttribute('aBg', new THREE.InstancedBufferAttribute(bgs, 3));
  geo.setAttribute('aHexMix', new THREE.InstancedBufferAttribute(hexMixes, 1));
  geo.setAttribute('aBadge', new THREE.InstancedBufferAttribute(badges, 1));

  const mat = crearMaterialCeldas(THREE, atlas);
  const mesh = new THREE.InstancedMesh(geo, mat, total);
  mesh.frustumCulled = false;
  root.add(mesh);

  const colScarlet = new THREE.Color('#d1092b');
  const colPlum = new THREE.Color('#53245f');
  const colPlumDeep = new THREE.Color('#351745');
  const colViolet = new THREE.Color('#7025b6');
  const colWhite = new THREE.Color('#fcfafc');
  const colRoof = new THREE.Color('#f4edf7');
  const colLavender = new THREE.Color('#e6d5ef');
  const colSkinBg = new THREE.Color('#faf6fc');

  const inkAttr = geo.getAttribute('aInk');
  const bgAttr = geo.getAttribute('aBg');
  const hexAttr = geo.getAttribute('aHexMix');

  const dummy = new THREE.Object3D();
  const qSphere = new THREE.Quaternion();
  const qMap = new THREE.Quaternion();
  const qArch = new THREE.Quaternion();
  const qFinal = new THREE.Quaternion();
  const vUp = new THREE.Vector3(0, 1, 0);
  const vNormal = new THREE.Vector3();
  const vPos = new THREE.Vector3();
  const vLook = new THREE.Vector3();
  const tmpInk = new THREE.Color();
  const tmpBg = new THREE.Color();
  const mRot = new THREE.Matrix4();
  const eArch = new THREE.Euler();

  eArch.set(-Math.PI / 2, 0, 0);
  qMap.setFromEuler(eArch);

  const pointer = { x: 0, y: 0, active: false, strength: 0 };
  function setPointer(nx, ny, active) {
    pointer.x = nx;
    pointer.y = ny;
    pointer.active = Boolean(active);
  }

  function puntoEnRed(u) {
    const seg = u * 3;
    const aIdx = Math.min(2, Math.floor(seg));
    const localU = seg - aIdx;
    const pts = arcMeshes[aIdx].pts;
    const pIdx = Math.min(pts.length - 1, Math.floor(localU * (pts.length - 1)));
    return pts[pIdx];
  }

  function update(tRaw, opts = {}) {
    const resaltar = Boolean(opts.resaltarRecorrido);
    const st = evaluarEstadoFriday(tRaw);
    const t = st.t;

    pointer.strength += ((pointer.active ? 1 : 0) - pointer.strength) * 0.16;

    const faseCiclo = t * OMEGA_CICLO;
    const breath = 1 + 0.03 * Math.sin(faseCiclo * 5);
    const sphereSpin = Math.sin(faseCiclo) * 0.38;

    hexShellGroup.visible = st.hexMix > 0.04;
    if (hexShellGroup.visible) {
      hexShellGroup.scale.setScalar(breath * (0.78 + 0.22 * st.hexMix));
      hexShellGroup.rotation.y = sphereSpin * 0.75;
      hexShellMats.forEach((m, rIdx) => {
        m.opacity = (0.3 - rIdx * 0.06) * st.hexMix;
      });
    }

    // Arcos entre azoteas (se recogen limpios en 11.0–11.24 s)
    arcMeshes.forEach((am, aIdx) => {
      const pArc = resaltar ? 1 : st.arcos[aIdx];
      am.line.visible = pArc > 0.02;
      if (am.line.visible && typeof am.geo.setDrawRange === 'function') {
        am.geo.setDrawRange(0, Math.max(2, Math.round(pArc * am.count)));
      }
      am.mat.opacity = Math.min(1, pArc * 1.4) * 0.92;
    });

    const gVals = resaltar ? [1, 1, 1] : st.grupos;

    for (let i = 0; i < total; i++) {
      const c = cells[i];
      const pMap = st.mapaProg;
      const pGrow = st.crecimientoPorAnillo[c.ring];

      // 1) SER: piel hexagonal respirando (periódica en 14 s)
      const th = c.sTheta + (c.isLambda ? Math.sin(faseCiclo * 2) * 0.07 : sphereSpin);
      const wave = 0.028 * Math.sin(c.sPhi * 5 + th * 2 - faseCiclo * 4);
      const rS = sphereR * breath * (1 + wave) + (c.isLambda ? 0.11 : 0);
      const sx = Math.sin(c.sPhi) * Math.sin(th) * rS;
      const sy = Math.cos(c.sPhi) * rS + sphereCenterY;
      const sz = Math.sin(c.sPhi) * Math.cos(th) * rS;

      vNormal.set(sx, sy - sphereCenterY, sz).normalize();
      vLook.set(sx + vNormal.x, sy + vNormal.y, sz + vNormal.z);
      mRot.lookAt(vLook, vPos.set(sx, sy, sz), vUp);
      qSphere.setFromRotationMatrix(mRot);

      // 2) MAPA plano de hexágonos sobre el suelo -> 3) OLA DE TORRES
      const my = groundY + 0.02;
      const cx = c.mx + (c.bx - c.mx) * pGrow;
      const cy = my + (c.by - my) * pGrow;
      const cz = c.mz + (c.bz - c.mz) * pGrow;

      let px = sx + (cx - sx) * pMap;
      let py = sy + (cy - sy) * pMap;
      let pz = sz + (cz - sz) * pMap;

      // LA λ escarlata cruza el vacío entre azoteas en 7.0–9.0 s y vuelve a Ventas
      if (c.isLambda && !st.enRegreso && st.viajeProg > 0.001 && st.viajeProg < 0.999) {
        const [ax, ay, az] = puntoEnRed(st.viajeProg);
        px = ax;
        py = ay + 0.08;
        pz = az;
      } else if (c.isLambda && st.enRegreso) {
        const arcLam = Math.sin(st.regreso * Math.PI);
        px += arcLam * 0.35;
        pz += arcLam * 0.42;
      }

      eArch.set(c.rx, c.ry, c.rz);
      qArch.setFromEuler(eArch);
      qFinal.copy(qSphere).slerp(qMap, pMap).slerp(qArch, pGrow);

      if (pointer.strength > 0.01) {
        const dx = px - pointer.x * 2.4;
        const dy = py - pointer.y * 2.0;
        const dist = Math.hypot(dx, dy);
        if (dist < 1.15) {
          const k = (1 - dist / 1.15) * pointer.strength * 0.28;
          dummy.rotation.setFromQuaternion(qFinal);
          dummy.rotation.y += dx * k;
          dummy.rotation.x -= dy * k;
          qFinal.setFromEuler(dummy.rotation);
        }
      }

      const scaleSer = c.isLambda ? 1.7 : 1.28;
      if (c.face === 'roof') {
        const sxF = scaleSer + (2.05 - scaleSer) * pGrow;
        const syF = scaleSer + (1.12 - scaleSer) * pGrow;
        dummy.scale.set(sxF, syF, 1);
      } else {
        const scaleArq = c.isLambda ? 1.55 : 0.96;
        dummy.scale.setScalar(scaleSer + (scaleArq - scaleSer) * pMap);
      }

      dummy.position.set(px, py, pz);
      dummy.quaternion.copy(qFinal);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      const gLit = gVals[c.grupo] || 0;
      if (c.isLambda) {
        tmpInk.copy(colScarlet);
        tmpBg.copy(colWhite);
      } else if (c.face === 'right') {
        tmpBg.copy(colSkinBg).lerp(colPlumDeep, pGrow);
        tmpInk.copy(colViolet).lerp(colLavender, pGrow);
        if (gLit > 0.05 && c.floor === c.floors - 1) {
          tmpInk.lerp(colScarlet, gLit * 0.8);
        }
      } else if (c.face === 'roof') {
        tmpBg.copy(colSkinBg).lerp(colRoof, pGrow);
        tmpInk.copy(colViolet);
        if (gLit > 0.05 && c.floor === c.floors - 1) {
          tmpBg.lerp(colLavender, gLit * 0.6);
          tmpInk.lerp(colScarlet, gLit * 0.9);
        }
      } else {
        tmpBg.copy(colSkinBg).lerp(colWhite, pGrow);
        tmpInk.copy(c.towerIdx % 2 === 0 ? colViolet : colPlum);
        if (gLit > 0.05 && c.floor === c.floors - 1) {
          tmpInk.lerp(colScarlet, gLit * 0.9);
        }
      }

      inkAttr.setXYZ(i, tmpInk.r, tmpInk.g, tmpInk.b);
      bgAttr.setXYZ(i, tmpBg.r, tmpBg.g, tmpBg.b);
      hexAttr.setX(i, 1 - pGrow);
    }

    mesh.instanceMatrix.needsUpdate = true;
    inkAttr.needsUpdate = true;
    bgAttr.needsUpdate = true;
    hexAttr.needsUpdate = true;

    return st;
  }

  function resize(w, h) {
    const aspect = w / Math.max(h, 1);
    camera.left = -halfHBase * aspect;
    camera.right = halfHBase * aspect;
    camera.top = halfHBase + shiftY;
    camera.bottom = -halfHBase + shiftY;
    camera.updateProjectionMatrix();
  }

  function dispose() {
    mesh.dispose();
    geo.dispose();
    mat.dispose();
    gridGeo.dispose();
    gridMat.dispose();
    arcMeshes.forEach((am) => {
      am.geo.dispose();
      am.mat.dispose();
    });
    hexShellGeos.forEach((g) => g.dispose());
    hexShellMats.forEach((m) => m.dispose());
  }

  return {
    duracion: FRIDAY_DURACION,
    tiempoEstatico: FRIDAY_TIEMPO_ESTATICO,
    scene,
    camera,
    update,
    resize,
    setPointer,
    dispose,
  };
}
