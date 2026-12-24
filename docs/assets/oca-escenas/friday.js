/**
 * Escena FRIDAY · Parte 1C («La piel se vuelve arquitectura» — Ciudad, 14 s).
 * Conservación total de la materia (490 celdas-glifo en un único InstancedMesh):
 *   0.0–2.0 s  : El ser de piel hexagonal regular 1:1 respira (la λ escarlata vive en su piel frontal).
 *   2.0–4.0 s  : La piel se abre y cae como UN mapa continuo de hexágonos con contorno isométrico completo.
 *   4.0–7.0 s  : Nueve torres al tresbolillo (altas atrás, bajas adelante) crecen en ola desde el centro;
 *                cada núcleo opaco interior aparece solo a la altura cuyos glifos ya aterrizaron y
 *                desaparece antes de despegar la piel.
 *   7.0–9.0 s  : Al alcanzar su altura la última torre, la λ cruza el vacío entre azoteas (dejando celda
 *                clara en Ventas) y despierta la red con arcos de grosor uniforme orientados a cámara.
 *   9.0–11.0 s : Ciudad quieta con arcos y grupos encendidos.
 *  11.0–14.0 s : Los arcos se recogen y las torres regresan al ser respirando (cierre C∞ 14 -> 0, <2 px).
 */

export const FRIDAY_DURACION = 14;
export const FRIDAY_TIEMPO_ESTATICO = 10.0;
const OMEGA_CICLO = (Math.PI * 2) / FRIDAY_DURACION;

const GLYPHS = '01λ{}<>/+=:.*AB57';
const GLYPH_LAMBDA = 2; // 'λ'

const INV_SQRT2 = Math.SQRT1_2;

function desdeSQ(s, q) {
  return { x: (s + q) * INV_SQRT2, z: (q - s) * INV_SQRT2 };
}

// 9 torres al tresbolillo en (s, q, pisos): altas atrás (q<0), medias en medio (q=0), bajas adelante (q>0)
// Total pisos = 5+7+5 + 4+3+3+4 + 2+2 = 35 pisos × 14 celdas/piso = 490 celdas-glifo
export const FRIDAY_TORRES = [
  { id: 'atras_o', s: -1.1, q: -1.42, floors: 5, halfW: 0.27, ring: 1, grupo: 1 },
  { id: 'inventario', s: 0.0, q: -1.42, floors: 7, halfW: 0.3, ring: 0, grupo: 1 },
  { id: 'atras_e', s: 1.1, q: -1.42, floors: 5, halfW: 0.27, ring: 1, grupo: 2 },
  { id: 'medio_oo', s: -1.65, q: 0.0, floors: 4, halfW: 0.25, ring: 2, grupo: 0 },
  { id: 'medio_o', s: -0.55, q: 0.0, floors: 3, halfW: 0.25, ring: 1, grupo: 1 },
  { id: 'medio_e', s: 0.55, q: 0.0, floors: 3, halfW: 0.25, ring: 1, grupo: 2 },
  { id: 'medio_ee', s: 1.65, q: 0.0, floors: 4, halfW: 0.25, ring: 2, grupo: 2 },
  { id: 'ventas', s: -1.1, q: 1.36, floors: 2, halfW: 0.27, ring: 2, grupo: 0 },
  { id: 'contabilidad', s: 1.1, q: 1.36, floors: 2, halfW: 0.27, ring: 2, grupo: 2 },
].map((tr) => {
  const { x, z } = desdeSQ(tr.s, tr.q);
  return { ...tr, cx: x, cz: z };
});

export const FRIDAY_TOTAL_GLIFOS = FRIDAY_TORRES.reduce((acc, tr) => acc + tr.floors * 14, 0); // 490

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
 * Factor de altura del núcleo opaco de una torre según su progreso de crecimiento:
 * - Solo crece una vez que los glifos ya aterrizaron en la torre (pGrow >= 0.88).
 * - Al regreso desaparece ANTES de que despegue la piel (pGrow <= 0.94 -> 0).
 */
export function factorNucleoTorre(pGrow, enRegreso) {
  const s = enRegreso ? smooth(0.985, 1.0, pGrow) : smooth(0.96, 1.0, pGrow);
  return Math.min(pGrow, s);
}

/**
 * Evaluador determinista de fases de FRIDAY en t ∈ [0, 14].
 */
export function evaluarEstadoFriday(tRaw) {
  const t = ((tRaw % FRIDAY_DURACION) + FRIDAY_DURACION) % FRIDAY_DURACION;
  const enRegreso = t >= 11.0;
  const regreso = smooth(11.0, 14.0, t);

  // Despliegue de piel a UN mapa continuo con contorno de rombo isométrico (2.0–4.0 s)
  const mapaProg = enRegreso
    ? 1 - easeInOutCubic(clamp01((t - 11.6) / 2.35))
    : easeInOutCubic(clamp01((t - 2.0) / 1.85));

  // Ola de crecimiento desde el centro hacia los bordes (4.0–7.0 s)
  const crecimientoPorAnillo = [0, 1, 2].map((ring) => {
    if (enRegreso) {
      const iniR = 11.05 + (2 - ring) * 0.22;
      return 1 - easeInOutCubic(clamp01((t - iniR) / 1.15));
    }
    const ini = 4.0 + ring * 0.52;
    const dur = 1.65;
    return easeOutCubic(clamp01((t - ini) / dur));
  });

  // Factor de núcleo opaco por anillo (nunca supera los pisos con glifos ya aterrizados)
  const nucleoPorAnillo = crecimientoPorAnillo.map((pGrow) => factorNucleoTorre(pGrow, enRegreso));

  // Conexiones entre azoteas (7.0–9.0 s), sostenidas 9.0–11.0 s, recogidas 11.0–11.24 s
  const apagar = 1 - smooth(11.0, 11.24, t);
  const arco1 = smooth(6.95, 7.65, t) * apagar;
  const arco2 = smooth(7.55, 8.25, t) * apagar;
  const arco3 = smooth(8.2, 8.95, t) * apagar;

  const grupos = [
    smooth(6.85, 7.1, t) * apagar,
    smooth(7.45, 7.75, t) * apagar,
    smooth(8.05, 8.35, t) * apagar,
  ];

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
    nucleoPorAnillo,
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

/**
 * Cinta 3D orientada a la cámara ortográfica fija:
 * N = normalize(cross(T, V)) garantiza el MISMO grosor en pantalla para los tres arcos sin importar su ángulo.
 */
function crearCintaArcoCamara(THREE, pts, viewDir, ancho = 0.025) {
  const segs = pts.length - 1;
  const verts = new Float32Array(pts.length * 2 * 3);
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const tz = next[2] - prev[2];
    // cross(T, V)
    let nx = ty * viewDir[2] - tz * viewDir[1];
    let ny = tz * viewDir[0] - tx * viewDir[2];
    let nz = tx * viewDir[1] - ty * viewDir[0];
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx = (nx / nLen) * ancho;
    ny = (ny / nLen) * ancho;
    nz = (nz / nLen) * ancho;

    const p = pts[i];
    verts[i * 6] = p[0] + nx;
    verts[i * 6 + 1] = p[1] + ny;
    verts[i * 6 + 2] = p[2] + nz;
    verts[i * 6 + 3] = p[0] - nx;
    verts[i * 6 + 4] = p[1] - ny;
    verts[i * 6 + 5] = p[2] - nz;
  }
  const indices = [];
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  if (typeof geo.setIndex === 'function') geo.setIndex(indices);
  if (typeof geo.setDrawRange === 'function') geo.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xd1092b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return { geo, mat, mesh, totalIndices: indices.length, pts };
}

export function construirEscenaFriday(THREE, atlas, compacto) {
  const scene = new THREE.Scene();

  const halfHBase = 2.32;
  const shiftY = -0.06;
  const camera = new THREE.OrthographicCamera(-halfHBase, halfHBase, halfHBase + shiftY, -halfHBase + shiftY, 0.1, 40);
  camera.position.set(10, 8.165, 10);
  camera.lookAt(0, -0.14, 0);

  // Dirección de vista fija normalizada para arcos de grosor uniforme en pantalla
  const vRaw = [-10, -8.305, -10];
  const vLen = Math.hypot(...vRaw);
  const viewDir = vRaw.map((v) => v / vLen);

  const root = new THREE.Group();
  scene.add(root);

  const groundY = -1.28;
  const floorH = 0.28;

  // Rejilla isométrica de rombo en el suelo (misma perspectiva que ARIS y ARIA)
  const gridPts = [];
  for (let gx = -5; gx <= 5; gx++) {
    for (let gz = -5; gz <= 5; gz++) {
      gridPts.push(gx * 0.36, groundY, gz * 0.36);
    }
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
  const gridMat = new THREE.PointsMaterial({ color: 0xc8b6d6, size: compacto ? 2.4 : 3.0, sizeAttenuation: false });
  root.add(new THREE.Points(gridGeo, gridMat));

  // Contorno fino de rombo isométrico del suelo (visible en mapa y ciudad, oculto detrás del ser)
  const mapRadius = 1.74;
  const footGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-mapRadius, groundY + 0.005, -mapRadius),
    new THREE.Vector3(mapRadius, groundY + 0.005, -mapRadius),
    new THREE.Vector3(mapRadius, groundY + 0.005, mapRadius),
    new THREE.Vector3(-mapRadius, groundY + 0.005, mapRadius),
    new THREE.Vector3(-mapRadius, groundY + 0.005, -mapRadius),
  ]);
  const footMat = new THREE.LineBasicMaterial({ color: 0x7025b6, transparent: true, opacity: 0.0 });
  const footLine = new THREE.Line(footGeo, footMat);
  footLine.visible = false;
  root.add(footLine);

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
  const sphereCenterY = 0.12;
  hexShellGroup.position.set(0, sphereCenterY, 0);
  root.add(hexShellGroup);

  // Núcleos opacos interiores (ligeramente menores que cada torre; aparecen solo cuando los glifos ya aterrizaron)
  const coreMat = new THREE.MeshBasicMaterial({ color: 0x351745, depthWrite: true });
  const roofCapMat = new THREE.MeshBasicMaterial({ color: 0xf4edf7, depthWrite: true });
  const towerCores = FRIDAY_TORRES.map((tr) => {
    const hTotal = tr.floors * floorH;
    const g = new THREE.BoxGeometry(tr.halfW * 1.74, hTotal * 0.94, tr.halfW * 1.74);
    const m = new THREE.Mesh(g, coreMat);
    m.visible = false;
    root.add(m);
    // Tapa clara en la azotea de Ventas para que no quede hueco oscuro al salir la λ
    let capGeo = null;
    let capMesh = null;
    if (tr.id === 'ventas') {
      capGeo = new THREE.PlaneGeometry(tr.halfW * 1.92, tr.halfW * 1.92);
      capMesh = new THREE.Mesh(capGeo, roofCapMat);
      capMesh.rotation.set(-Math.PI / 2, 0, 0);
      capMesh.visible = false;
      root.add(capMesh);
    }
    return { geo: g, mesh: m, capGeo, capMesh, tr, hTotal };
  });

  // Tres arcos escarlata con grosor uniforme en pantalla (cinta orientada a la cámara)
  const topDe = (id) => {
    const tr = FRIDAY_TORRES.find((x) => x.id === id);
    return [tr.cx, groundY + tr.floors * floorH + 0.08, tr.cz];
  };
  const pVentas = topDe('ventas');
  const pInv = topDe('inventario');
  const pCont = topDe('contabilidad');

  const arcRibbons = [
    crearCintaArcoCamara(THREE, muestrearArco(pVentas, pInv, 0.42, 24), viewDir, 0.025),
    crearCintaArcoCamara(THREE, muestrearArco(pInv, pCont, 0.42, 24), viewDir, 0.025),
    crearCintaArcoCamara(THREE, muestrearArco(pCont, pVentas, 0.34, 24), viewDir, 0.025),
  ];
  arcRibbons.forEach((ar) => root.add(ar.mesh));

  // Geometría CUADRADA 1:1 para hexágonos regulares en ser y mapa
  const cellBase = 0.15;
  const geo = new THREE.PlaneGeometry(cellBase, cellBase);
  const total = FRIDAY_TOTAL_GLIFOS;
  const glyphs = new Float32Array(total);
  const inks = new Float32Array(total * 3);
  const bgs = new Float32Array(total * 3);
  const hexMixes = new Float32Array(total);
  const badges = new Float32Array(total);

  // Mapa continuo de 490 hexágonos con CONTORNO DE ROMBO ISOMÉTRICO COMPLETO (en coordenadas mundo x,z):
  // 28 filas simétricas de longitud 11..24..11 en mundo (x, z) -> suma exacta 490, cero filas a medias
  const mapCoords = [];
  const halfLens = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];
  const rowLens = [...halfLens, ...[...halfLens].reverse()]; // 28 filas, suma exacta = 490
  const maxSpan = 1.66;
  for (let r = 0; r < rowLens.length; r++) {
    const count = rowLens[r];
    const vNorm = (r / (rowLens.length - 1)) * 2 - 1; // -1..+1 en eje z mundo
    const zW = vNorm * maxSpan;
    const rowSpan = maxSpan * (0.45 + 0.55 * (1 - Math.abs(vNorm)));
    for (let c = 0; c < count; c++) {
      const uNorm = count > 1 ? (c / (count - 1)) * 2 - 1 : 0;
      const xW = uNorm * rowSpan;
      mapCoords.push({ x: xW, z: zW, s: (xW - zW) * INV_SQRT2, q: (xW + zW) * INV_SQRT2 });
    }
  }

  const cells = [];
  let idx = 0;
  for (let tIdx = 0; tIdx < FRIDAY_TORRES.length; tIdx++) {
    const tr = FRIDAY_TORRES[tIdx];
    const stepC = (tr.halfW * 2) / 5;
    for (let fl = 0; fl < tr.floors; fl++) {
      const fy = groundY + (fl + 0.5) * floorH;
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
          ts: tr.s,
          tq: tr.q,
          rx: 0,
          ry: 0,
          rz: 0,
          sxArq: (stepC / cellBase) * 1.05,
          syArq: (floorH / cellBase) * 0.94,
          isLambda: false,
        });
        idx++;
      }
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
          ts: tr.s,
          tq: tr.q,
          rx: 0,
          ry: Math.PI / 2,
          rz: 0,
          sxArq: (stepC / cellBase) * 1.05,
          syArq: (floorH / cellBase) * 0.94,
          isLambda: false,
        });
        idx++;
      }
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
            ts: tr.s,
            tq: tr.q,
            rx: -Math.PI / 2,
            ry: 0,
            rz: 0,
            sxArq: (tr.halfW / cellBase) * 1.04,
            syArq: (tr.halfW / cellBase) * 1.04,
            isLambda: false,
          });
          idx++;
        }
      }
    }
  }

  // Asignación óptima hexágono <-> torre por distancia en el plano del suelo (x, z) con cupo exacto:
  // 1) Ordenar todas las parejas (hex, torre) por distancia y llenar cupos;
  // 2) Intercambiar pares mientras baje la distancia total (elimina islas sueltas).
  const cupos = FRIDAY_TORRES.map((tr) => tr.floors * 14);
  const asignadoA = new Int8Array(total).fill(-1);
  const parejas = [];
  for (let m = 0; m < total; m++) {
    const mp = mapCoords[m];
    for (let tIdx = 0; tIdx < FRIDAY_TORRES.length; tIdx++) {
      const tr = FRIDAY_TORRES[tIdx];
      parejas.push({ m, tIdx, d: Math.hypot(mp.x - tr.cx, mp.z - tr.cz) });
    }
  }
  parejas.sort((a, b) => a.d - b.d);
  const usadosPorTorre = new Int32Array(FRIDAY_TORRES.length);
  for (const p of parejas) {
    if (asignadoA[p.m] !== -1) continue;
    if (usadosPorTorre[p.tIdx] >= cupos[p.tIdx]) continue;
    asignadoA[p.m] = p.tIdx;
    usadosPorTorre[p.tIdx]++;
  }
  // Refinamiento por intercambio de pares (2-opt) hasta converger
  const distMT = (m, tIdx) => Math.hypot(mapCoords[m].x - FRIDAY_TORRES[tIdx].cx, mapCoords[m].z - FRIDAY_TORRES[tIdx].cz);
  for (let pass = 0; pass < 6; pass++) {
    let swaps = 0;
    for (let i = 0; i < total; i++) {
      const ti = asignadoA[i];
      const dii = distMT(i, ti);
      for (let j = i + 1; j < total; j++) {
        const tj = asignadoA[j];
        if (ti === tj) continue;
        if (distMT(i, tj) + distMT(j, ti) + 1e-6 < dii + distMT(j, tj)) {
          asignadoA[i] = tj;
          asignadoA[j] = ti;
          swaps++;
          break;
        }
      }
    }
    if (swaps === 0) break;
  }

  // Dentro de cada torre: los hexágonos más cercanos a la base van a los pisos bajos y despegan primero
  const celdasPorTorre = FRIDAY_TORRES.map(() => []);
  for (const c of cells) celdasPorTorre[c.towerIdx].push(c);
  const hexPorTorre = FRIDAY_TORRES.map(() => []);
  for (let m = 0; m < total; m++) {
    const tIdx = asignadoA[m];
    hexPorTorre[tIdx].push({ m, d: distMT(m, tIdx) });
  }
  for (let tIdx = 0; tIdx < FRIDAY_TORRES.length; tIdx++) {
    const lista = celdasPorTorre[tIdx];
    const hexes = hexPorTorre[tIdx];
    hexes.sort((a, b) => a.d - b.d);
    lista.sort((a, b) => a.floor - b.floor);
    const maxDist = hexes[hexes.length - 1]?.d || 1;
    for (let k = 0; k < lista.length; k++) {
      const mp = mapCoords[hexes[k].m];
      lista[k].mx = mp.x;
      lista[k].mz = mp.z;
      lista[k].rNorm = maxDist > 1e-4 ? clamp01(hexes[k].d / maxDist) : 0;
    }
  }

  const lambdaCell = cells.find((c) => c.towerId === 'ventas' && c.floor === c.floors - 1 && c.face === 'roof');
  if (lambdaCell) lambdaCell.isLambda = true;

  const sphereR = 1.38;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < total; i++) {
    const cell = cells[i];
    const yNorm = 1 - ((i + 0.5) / total) * 2;
    const phi = Math.acos(Math.max(-0.96, Math.min(0.96, yNorm)));
    const theta = (i * goldenAngle) % (Math.PI * 2);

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
    const pts = arcRibbons[aIdx].pts;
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

    const footOp = (1 - st.hexMix) * 0.32;
    footLine.visible = footOp > 0.02;
    footMat.opacity = footOp;

    // Núcleos opacos: solo alcanzan la altura cuyos glifos ya aterrizaron; desaparecen antes de despegar la piel
    towerCores.forEach((tc) => {
      const fCore = st.nucleoPorAnillo[tc.tr.ring];
      tc.mesh.visible = fCore > 0.01;
      if (tc.mesh.visible) {
        const sy = Math.max(0.01, fCore);
        tc.mesh.scale.set(1, sy, 1);
        tc.mesh.position.set(tc.tr.cx, groundY + (tc.hTotal * 0.47) * sy, tc.tr.cz);
      }
      if (tc.capMesh) {
        tc.capMesh.visible = fCore > 0.92;
        if (tc.capMesh.visible) {
          tc.capMesh.position.set(tc.tr.cx, groundY + tc.hTotal - 0.012, tc.tr.cz);
        }
      }
    });

    // Arcos 3D con grosor uniforme orientados a cámara (se recogen en 11.0–11.24 s)
    arcRibbons.forEach((ar, aIdx) => {
      const pArc = resaltar ? 1 : st.arcos[aIdx];
      ar.mesh.visible = pArc > 0.02;
      if (ar.mesh.visible && typeof ar.geo.setDrawRange === 'function') {
        const idxCount = Math.floor((pArc * ar.totalIndices) / 6) * 6;
        ar.geo.setDrawRange(0, Math.max(6, idxCount));
      }
      ar.mat.opacity = Math.min(1, pArc * 1.4) * 0.94;
    });

    const gVals = resaltar ? [1, 1, 1] : st.grupos;

    for (let i = 0; i < total; i++) {
      const c = cells[i];
      const pMap = st.mapaProg;
      // Escalonamiento local por distancia a la base de su torre (invertido al regresar, cero cortes de lado a lado)
      let pGrow;
      if (st.enRegreso) {
        const iniR = 11.05 + (2 - c.ring) * 0.22 + (1 - c.rNorm) * 0.22;
        pGrow = 1 - easeInOutCubic(clamp01((t - iniR) / 0.93));
      } else {
        const ini = 4.0 + c.ring * 0.52 + c.rNorm * 0.34;
        pGrow = easeOutCubic(clamp01((t - ini) / 1.31));
      }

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

      const my = groundY + 0.02;
      const cx = c.mx + (c.bx - c.mx) * pGrow;
      const cy = my + (c.by - my) * pGrow;
      const cz = c.mz + (c.bz - c.mz) * pGrow;

      let px = sx + (cx - sx) * pMap;
      let py = sy + (cy - sy) * pMap;
      let pz = sz + (cz - sz) * pMap;

      if (c.isLambda && !st.enRegreso && st.viajeProg > 0.001 && st.viajeProg < 0.999) {
        const [ax, ay, az] = puntoEnRed(st.viajeProg);
        px = ax;
        py = ay + 0.09;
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

      const scaleSer = c.isLambda ? 1.65 : 1.18;
      const scaleMap = c.isLambda ? 1.55 : 1.24;
      const sxBase = scaleSer + (scaleMap - scaleSer) * pMap;
      const syBase = sxBase;
      const sxFinal = sxBase + ((c.isLambda ? 1.55 : c.sxArq) - sxBase) * pGrow;
      const syFinal = syBase + ((c.isLambda ? 1.55 : c.syArq) - syBase) * pGrow;
      dummy.scale.set(sxFinal, syFinal, 1);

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
    towerCores.forEach((tc) => {
      tc.geo.dispose();
      if (tc.capGeo) tc.capGeo.dispose();
    });
    coreMat.dispose();
    roofCapMat.dispose();
    gridGeo.dispose();
    gridMat.dispose();
    footGeo.dispose();
    footMat.dispose();
    arcRibbons.forEach((ar) => {
      ar.geo.dispose();
      ar.mat.dispose();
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
