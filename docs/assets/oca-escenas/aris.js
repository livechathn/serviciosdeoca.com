/**
 * Prototipo ARIS · Parte 1C («La piel se vuelve arquitectura»).
 * Ciclo exacto de 12 s con conservación total de la materia (320 celdas-glifo):
 *   0.0–1.5 s : El ser de piel hexagonal con costuras geométricas respira (la λ escarlata vive en su piel frontal).
 *   1.5–3.0 s : Cuatro franjas se deslizan con tirones cortos en glitch (sin destellos) y se pliegan en
 *               CUATRO casas con techo a dos aguas y puerta alrededor de un núcleo plano en el suelo.
 *   3.0–4.0 s : Pausa de 1 s para contar claramente las 4 casas (con micro-desfase vivo entre 2.8 y 3.5 s).
 *   4.0–6.0 s : El núcleo se eleva como planta baja y las 4 casas se apilan de abajo arriba;
 *               cada techo se aplana para recibir la siguiente. La última entra desplazada
 *               medio hexágono y encaja en 6.0 s: las cinco ventanas forman un solo eje vertical.
 *   6.0–8.0 s : La λ escarlata sube por ese eje y enciende tres estaciones (cotizar, facturar, despachar).
 *   8.0–10.0 s: Edificio quieto de cinco pisos horizontales marcados (encuadre final de maqueta).
 *  10.0–12.0 s: El eje se curva y recoge los pisos de vuelta al ser respirando (cierre C∞ exacto 12 -> 0).
 *
 * Sin copias, sin fundidos ni destellos.
 */

export const ARIS_DURACION = 12;
export const ARIS_TIEMPO_ESTATICO = 8.8;
const OMEGA_CICLO = (Math.PI * 2) / ARIS_DURACION;

const GLYPHS = '01λ{}<>/+=:.*AB57';
const GLYPH_LAMBDA = 2; // 'λ'

// 5 pisos (0 = núcleo/planta baja, 1..4 = las 4 casas que se apilan)
// Cada piso: 24 glifos fachada izq (+Z, 8×3) + 24 fachada der (+X, 8×3) + 16 techo (+Y, 4×4) = 64
export const ARIS_TOTAL_GLIFOS = 5 * 64; // 320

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
 * Evaluador determinista de las fases de ARIS en t ∈ [0, 12].
 * Todas las variables convergen con continuidad C∞ entre t=12 y t=0.
 */
export function evaluarEstadoAris(tRaw) {
  const t = ((tRaw % ARIS_DURACION) + ARIS_DURACION) % ARIS_DURACION;

  // Regreso directo edificio -> esfera (10–12 s), corona primero (piso 4 -> piso 0)
  const regresoPorPiso = [0, 1, 2, 3, 4].map((f) => {
    if (t < 10.0) return 0;
    const inicio = 10.0 + (4 - f) * 0.14;
    const dur = 12.0 - inicio - 0.04;
    return easeInOutCubic(clamp01((t - inicio) / dur));
  });
  const regreso = smooth(10.0, 12.0, t);
  const enRegreso = t >= 10.0;

  // Desfase y formación de las 4 casas (1.5–3.0 s) alrededor del núcleo plano (piso 0)
  const casasProg = [0, 1, 2, 3, 4].map((f) => {
    if (enRegreso) return 1;
    if (f === 0) return easeInOutCubic(clamp01((t - 1.55) / 1.05));
    const inicio = 1.5 + (f - 1) * 0.24;
    return easeOutCubic(clamp01((t - inicio) / 0.8));
  });

  // Glitch espacial sin destellos: desfase lateral + micro-saltos corregidos entre 1.5 y 4.0 s
  const tironLateral = [0, 1, 2, 3, 4].map((f) => {
    if (f === 0 || enRegreso) return 0;
    const inicio = 1.5 + (f - 1) * 0.24;
    const dir = f % 2 === 1 ? 1 : -1;
    const u1 = clamp01((t - inicio) / 0.42);
    const p1 = Math.sin(u1 * Math.PI) * 0.42 * dir;
    const jInicio = 2.75 + (f - 1) * 0.24;
    const u2 = clamp01((t - jInicio) / 0.34);
    const p2 = Math.sin(u2 * Math.PI) * (f % 2 === 0 ? -0.24 : 0.22);
    return p1 + p2;
  });

  // Desfase vertical corto de glitch al saltar una casa antes de asentarse
  const saltoGlitchY = [0, 1, 2, 3, 4].map((f) => {
    if (f === 0 || enRegreso) return 0;
    const jInicio = 2.82 + (f - 1) * 0.22;
    const u = clamp01((t - jInicio) / 0.28);
    return Math.sin(u * Math.PI) * 0.16;
  });

  // Apilado de abajo arriba (4.0–5.65 s) + corrección de medio hexágono en casa 4 (5.65–6.0 s)
  const apiladoProg = [0, 1, 2, 3, 4].map((f) => {
    if (enRegreso) return 1;
    if (f === 0) return easeInOutCubic(clamp01((t - 3.95) / 0.48));
    const inicio = 4.18 + (f - 1) * 0.34;
    const dur = f === 4 ? 0.44 : 0.46;
    return easeInOutCubic(clamp01((t - inicio) / dur));
  });

  // Techo a dos aguas en las 4 casas: se aplana antes de encajar en la torre (cero rojo asomando en 5.0 s)
  const techoPitched = [0, 1, 2, 3, 4].map((f) => {
    if (f === 0 || enRegreso) return 0;
    const aparece = casasProg[f];
    const aplanaInicio = 3.92 + (f - 1) * 0.28;
    const aplana = easeInOutCubic(clamp01((t - aplanaInicio) / 0.34));
    return aparece * (1 - aplana);
  });

  // Puerta visible en las 4 casas mientras son casas individuales (desaparece al apilarse en pisos)
  const puertaCasa = [0, 1, 2, 3, 4].map((f) => {
    if (f === 0 || enRegreso) return 0;
    return casasProg[f] * (1 - apiladoProg[f]);
  });

  // Desplazamiento de medio hexágono en la última casa (piso 4) que encaja en 5.80–6.0 s
  let offsetMedioHex = 0;
  if (t >= 4.0 && t < 6.0) {
    const llega = easeOutCubic(clamp01((t - 5.15) / 0.4));
    const encaje = easeInOutCubic(clamp01((t - 5.76) / 0.22));
    offsetMedioHex = llega * (1 - encaje) * 0.44;
  }

  // Eje vertical de 5 ventanas alineado en 6.0–10.0 s
  const ejeAlineado = smooth(5.92, 6.0, t) * (1 - smooth(10.0, 10.3, t));

  // Recorrido del pedido (λ escarlata) en 3 entregas con reposo de 180 ms en cada estación (6.0–8.0 s):
  // Estación 1 (Cotizar, piso 1 = 0.25): sube 6.00–6.45, reposo 6.45–6.63
  // Estación 2 (Facturar, piso 2 = 0.50): sube 6.63–7.12, reposo 7.12–7.30
  // Estación 3 (Despachar, piso 4 = 1.00): sube 7.30–7.82, reposo 7.82–8.00
  let pedidoProg = 0;
  if (t >= 6.0 && t < 6.45) {
    pedidoProg = 0.25 * easeInOutCubic((t - 6.0) / 0.45);
  } else if (t >= 6.45 && t < 6.63) {
    pedidoProg = 0.25;
  } else if (t >= 6.63 && t < 7.12) {
    pedidoProg = 0.25 + 0.25 * easeInOutCubic((t - 6.63) / 0.49);
  } else if (t >= 7.12 && t < 7.3) {
    pedidoProg = 0.5;
  } else if (t >= 7.3 && t < 7.82) {
    pedidoProg = 0.5 + 0.5 * easeInOutCubic((t - 7.3) / 0.52);
  } else if (t >= 7.82 && t <= 10.0) {
    pedidoProg = 1.0;
  } else if (t > 10.0) {
    pedidoProg = 1.0 - smooth(10.0, 10.25, t);
  }

  // Tres estaciones encendidas al llegar cada entrega y conservando trazo escarlata hasta 10.0 s
  const apagarTrazos = 1 - smooth(10.0, 10.35, t);
  const estaciones = [
    smooth(6.4, 6.5, t) * apagarTrazos,
    smooth(7.08, 7.18, t) * apagarTrazos,
    smooth(7.78, 7.88, t) * apagarTrazos,
  ];

  const arquiGlobal = enRegreso
    ? 1 - regreso
    : Math.max(casasProg[1], casasProg[2], casasProg[3], casasProg[4]);
  const hexMix = 1 - arquiGlobal;

  let fase = 'respira';
  if (t >= 1.5 && t < 3.0) fase = 'desfase_casas';
  else if (t >= 3.0 && t < 4.0) fase = 'contar_casas';
  else if (t >= 4.0 && t < 6.0) fase = 'apilado_encaje';
  else if (t >= 6.0 && t < 8.0) fase = 'pedido_eje';
  else if (t >= 8.0 && t < 10.0) fase = 'quietud';
  else if (t >= 10.0) fase = 'regreso';

  return {
    t,
    fase,
    regreso,
    regresoPorPiso,
    enRegreso,
    hexMix,
    casasProg,
    tironLateral,
    saltoGlitchY,
    apiladoProg,
    techoPitched,
    puertaCasa,
    offsetMedioHex,
    ejeAlineado,
    pedidoProg,
    estaciones,
  };
}

function crearMaterialCeldas(THREE, atlas) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uAtlas: { value: atlas },
    },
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

        // Costura hexagonal nítida en el ser; unión continua sin rayas verticales en edificio
        float hexEdge = smoothstep(-0.13, -0.015, dHex) * vHexMix;
        vec3 seamCol = vec3(0.439, 0.145, 0.714);
        vec3 base = mix(vBg, seamCol, hexEdge * 0.62);

        // Borde horizontal superior/inferior sutil al apilar en pisos
        float hEdge = smoothstep(0.86, 0.98, abs(p.y)) * (1.0 - vHexMix);
        base = mix(base, vInk, hEdge * 0.16);

        float insideGlyph = step(0.1, vCellUv.x) * step(vCellUv.x, 0.9) * step(0.1, vCellUv.y) * step(vCellUv.y, 0.9);
        float mask = texture2D(uAtlas, vUv).a * insideGlyph;

        // Realce limpio para la λ escarlata (anillo fino, cero destello)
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

export function construirEscenaAris(THREE, atlas, compacto) {
  const scene = new THREE.Scene();

  // Cámara isométrica fija (desplazada +0.12 en top/bottom para que quepan punta de torre y casa frontal)
  const halfHBase = 2.32;
  const shiftY = 0.12;
  const camera = new THREE.OrthographicCamera(-halfHBase, halfHBase, halfHBase + shiftY, -halfHBase + shiftY, 0.1, 40);
  camera.position.set(10, 8.165, 10);
  camera.lookAt(0, -0.18, 0);

  const root = new THREE.Group();
  scene.add(root);

  // Rejilla isométrica sutil en el suelo (geometría aprobada de 65ca027)
  const groundY = -1.3;
  const gridPts = [];
  for (let gx = -4; gx <= 4; gx++) {
    for (let gz = -4; gz <= 4; gz++) {
      if (Math.abs(gx) + Math.abs(gz) <= 5) {
        gridPts.push(gx * 0.4, groundY, gz * 0.4);
      }
    }
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
  const gridMat = new THREE.PointsMaterial({ color: 0xc8b6d6, size: compacto ? 2.6 : 3.2, sizeAttenuation: false });
  root.add(new THREE.Points(gridGeo, gridMat));

  // Huella perimetral del suelo (oculta detrás del ser en 0–1.5 s; aparece al desplegar arquitectura)
  const footprint = 1.38;
  const footGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-footprint, groundY, -footprint),
    new THREE.Vector3(footprint, groundY, -footprint),
    new THREE.Vector3(footprint, groundY, footprint),
    new THREE.Vector3(-footprint, groundY, footprint),
    new THREE.Vector3(-footprint, groundY, -footprint),
  ]);
  const footMat = new THREE.LineBasicMaterial({ color: 0x7025b6, transparent: true, opacity: 0.0 });
  const footLine = new THREE.Line(footGeo, footMat);
  footLine.visible = false;
  root.add(footLine);

  // Anillos hexagonales exteriores del ser inicial (orientados en el plano de cámara, nunca como cuadrado)
  const hexShellGroup = new THREE.Group();
  const hexShellGeos = [];
  const hexShellMats = [];
  for (let ring = 0; ring < 3; ring++) {
    const pts = [];
    const r = 1.2 + ring * 0.2;
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI * 2 + ring * 0.18;
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({
      color: ring === 0 ? 0xd1092b : 0x7025b6,
      transparent: true,
      opacity: 0.3 - ring * 0.05,
    });
    const line = new THREE.Line(g, m);
    line.rotation.set(-0.55 + ring * 0.12, Math.PI / 4 + ring * 0.14, 0);
    hexShellGroup.add(line);
    hexShellGeos.push(g);
    hexShellMats.push(m);
  }
  const sphereCenterY = 0.26;
  hexShellGroup.position.set(0, sphereCenterY, 0);
  root.add(hexShellGroup);

  // Líneas horizontales de losa entre pisos del edificio (marcan los 5 niveles como en la maqueta)
  const halfW = 0.84;
  const floorH = 0.64;
  const slabVerts = [];
  for (let f = 1; f <= 5; f++) {
    const sy = groundY + f * floorH;
    // Fachada frontal izquierda (+Z) y derecha (+X)
    slabVerts.push(-halfW, sy, halfW + 0.015, halfW, sy, halfW + 0.015);
    slabVerts.push(halfW + 0.015, sy, halfW, halfW + 0.015, sy, -halfW);
  }
  const slabGeo = new THREE.BufferGeometry();
  slabGeo.setAttribute('position', new THREE.Float32BufferAttribute(slabVerts, 3));
  const slabMat = new THREE.LineBasicMaterial({ color: 0x53245f, transparent: true, opacity: 0.0 });
  const slabLines = new THREE.LineSegments(slabGeo, slabMat);
  root.add(slabLines);

  // Línea escarlata del eje vertical de las 5 ventanas
  const axisX = 0.0;
  const axisZ = halfW + 0.06;
  const axisGeo = new THREE.BufferGeometry();
  const axisPos = new Float32Array(6);
  axisGeo.setAttribute('position', new THREE.BufferAttribute(axisPos, 3));
  const axisMat = new THREE.LineBasicMaterial({ color: 0xd1092b, transparent: true, opacity: 0.94 });
  const axisLine = new THREE.Line(axisGeo, axisMat);
  axisLine.visible = false;
  root.add(axisLine);

  // Tres trazos horizontales escarlata que se encienden y permanecen hasta 10 s (pisos 1, 2 y 4)
  const stationFloors = [1, 2, 4];
  const stationTraces = stationFloors.map((sf) => {
    const sy = groundY + 0.32 + sf * floorH;
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-halfW, sy, halfW + 0.03),
      new THREE.Vector3(halfW + 0.03, sy, halfW + 0.03),
      new THREE.Vector3(halfW + 0.03, sy, -halfW),
    ]);
    const m = new THREE.LineBasicMaterial({ color: 0xd1092b, transparent: true, opacity: 0.0 });
    const line = new THREE.Line(g, m);
    line.visible = false;
    root.add(line);
    return { geo: g, mat: m, line, floor: sf };
  });

  // Geometría única de las 320 celdas-glifo (flush horizontalmente, separación clara entre pisos)
  const total = ARIS_TOTAL_GLIFOS;
  const wallCols = 8;
  const wallRows = 3;
  const stepCol = (halfW * 2) / wallCols;      // 0.21 exacto
  const cellW = stepCol * 1.03;                // flush horizontal (cero columnas separadas)
  const rowH = 0.175;                          // 3 × 0.175 = 0.525, dejando 0.115 de losa entre pisos
  const geo = new THREE.PlaneGeometry(cellW, rowH);

  const glyphs = new Float32Array(total);
  const inks = new Float32Array(total * 3);
  const bgs = new Float32Array(total * 3);
  const hexMixes = new Float32Array(total);
  const badges = new Float32Array(total);

  // Posiciones de las 4 casas de 65ca027 (encajan con camera top/bottom + 0.12)
  const houseOffsets = [
    { x: 0.0, y: groundY + 0.03, z: 0.0 },       // 0: núcleo plano en el suelo (solo se cuentan 4 casas)
    { x: -1.04, y: groundY + 0.32, z: 0.68 },    // 1: casa SW
    { x: 1.04, y: groundY + 0.32, z: 0.68 },     // 2: casa SE
    { x: -1.02, y: groundY + 0.32, z: -0.78 },   // 3: casa NW
    { x: 1.02, y: groundY + 0.32, z: -0.78 },    // 4: casa NE (encaja al final con medio hexágono)
  ];

  const cells = [];
  const sphereR = 1.44;

  let idx = 0;
  for (let floor = 0; floor < 5; floor++) {
    // 1) Fachada frontal izquierda (+Z, 8×3 = 24)
    for (let r = 0; r < wallRows; r++) {
      for (let c = 0; c < wallCols; c++) {
        const lx = -halfW + (c + 0.5) * stepCol;
        const ly = (r - 1) * rowH;
        const lz = halfW;
        const isWindow = c === 4 && r === 1;
        const isDoor = floor >= 1 && c === 4 && (r === 0 || r === 1);
        cells.push({
          idx,
          floor,
          face: 'front',
          lx,
          ly,
          lz,
          rx: 0,
          ry: 0,
          rz: 0,
          isWindow,
          isDoor,
          isLambda: false,
          col: c,
          row: r,
        });
        idx++;
      }
    }
    // 2) Fachada frontal derecha (+X, 8×3 = 24)
    for (let r = 0; r < wallRows; r++) {
      for (let c = 0; c < wallCols; c++) {
        const lx = halfW;
        const ly = (r - 1) * rowH;
        const lz = halfW - (c + 0.5) * stepCol;
        cells.push({
          idx,
          floor,
          face: 'right',
          lx,
          ly,
          lz,
          rx: 0,
          ry: Math.PI / 2,
          rz: 0,
          isWindow: false,
          isDoor: false,
          isLambda: false,
          col: c,
          row: r,
        });
        idx++;
      }
    }
    // 3) Techo (+Y, 4×4 = 16: dos faldones cerrados como papel plegado en casas, losa plana en edificio)
    for (let rz = 0; rz < 4; rz++) {
      for (let rx = 0; rx < 4; rx++) {
        // Dos faldones simétricos cerrados hasta la cumbrera x=0 (sin huecos blancos ni cumbrera abierta)
        const lxFlat = -0.63 + rx * 0.42;
        const lxPitched = rx === 0 ? -0.61 : rx === 1 ? -0.21 : rx === 2 ? 0.21 : 0.61;
        const lz = -0.63 + rz * 0.42;
        const ly = rowH * 1.54;
        const slopeSide = rx < 2 ? -1 : 1;
        const ridgeHeight = rx === 1 || rx === 2 ? 0.44 : 0.16;
        cells.push({
          idx,
          floor,
          face: 'roof',
          lx: lxFlat,
          lxPitched,
          ly,
          lz,
          rx: -Math.PI / 2,
          ry: 0,
          rz: 0,
          slopeSide,
          ridgeHeight,
          isWindow: false,
          isDoor: false,
          isLambda: false,
          col: rx,
          row: rz,
        });
        idx++;
      }
    }
  }

  // LA λ escarlata única (celda ventana de planta baja)
  const lambdaCell = cells.find((c) => c.floor === 0 && c.isWindow);
  if (lambdaCell) lambdaCell.isLambda = true;

  // Asignar red hexagonal en esfera (5 bandas limpias) e identidad fija de glifo
  const perFloor = 64;
  for (let i = 0; i < total; i++) {
    const cell = cells[i];
    const localIdx = i % perFloor;
    const bandOrder = [2, 3, 1, 4, 0][cell.floor];
    const subRow = Math.floor(localIdx / 16);
    const subCol = localIdx % 16;
    const phi = 0.2 + (bandOrder * 4 + subRow + 0.5) * (Math.PI - 0.4) / 20;
    const theta = ((subCol + ((bandOrder + subRow) % 2) * 0.5) / 16) * Math.PI * 2;

    if (cell.isLambda) {
      cell.sPhi = Math.PI * 0.45;
      cell.sTheta = Math.PI * 0.25;
      glyphs[i] = GLYPH_LAMBDA;
      badges[i] = 1.0;
    } else {
      cell.sPhi = phi;
      cell.sTheta = theta;
      let g = (i * 5 + 3) % GLYPHS.length;
      if (g === GLYPH_LAMBDA && i % 11 !== 0) g = (g + 1) % GLYPHS.length;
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
  const colRoofHouse = new THREE.Color('#d1092b');
  const colLavender = new THREE.Color('#e6d5ef');
  const colSkinBg = new THREE.Color('#faf6fc');

  const inkAttr = geo.getAttribute('aInk');
  const bgAttr = geo.getAttribute('aBg');
  const hexAttr = geo.getAttribute('aHexMix');

  const dummy = new THREE.Object3D();
  const qSphere = new THREE.Quaternion();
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

  const pointer = { x: 0, y: 0, active: false, strength: 0 };
  function setPointer(nx, ny, active) {
    pointer.x = nx;
    pointer.y = ny;
    pointer.active = Boolean(active);
  }

  function update(tRaw, opts = {}) {
    const resaltar = Boolean(opts.resaltarRecorrido);
    const st = evaluarEstadoAris(tRaw);
    const t = st.t;

    pointer.strength += ((pointer.active ? 1 : 0) - pointer.strength) * 0.16;

    // Fases estrictamente periódicas en 12 s para cierre C∞ 12 -> 0
    const faseCiclo = t * OMEGA_CICLO;
    const breath = 1 + 0.032 * Math.sin(faseCiclo * 5);
    const sphereSpin = Math.sin(faseCiclo) * 0.42;

    // Anillos hexagonales del ser visibles cuando domina la piel hexagonal
    hexShellGroup.visible = st.hexMix > 0.04;
    if (hexShellGroup.visible) {
      hexShellGroup.scale.setScalar(breath * (0.75 + 0.25 * st.hexMix));
      hexShellGroup.rotation.y = sphereSpin * 0.8;
      hexShellMats.forEach((m, rIdx) => {
        m.opacity = (0.34 - rIdx * 0.06) * st.hexMix;
      });
    }

    // Huella isométrica solo visible en fases arquitectónicas (nunca como cuadrado detrás del ser)
    const footOp = (1 - st.hexMix) * 0.34;
    footLine.visible = footOp > 0.02;
    footMat.opacity = footOp;

    // Líneas horizontales de losa se recogen junto con el inicio del regreso (cero líneas flotando en 10.8–11.4 s)
    const slabVis = st.enRegreso ? 1 - smooth(10.0, 10.22, t) : smooth(5.65, 6.0, t);
    slabLines.visible = slabVis > 0.02;
    slabMat.opacity = Math.max(0, slabVis * 0.65);

    // Eje vertical de 5 ventanas (x alineado a columna 4: -halfW + 4.5 * stepCol)
    const winX = -halfW + 4.5 * stepCol;
    const baseWindowY = groundY + 0.32;
    const topWindowY = groundY + 0.32 + 4 * floorH;
    const lambdaAxisY = baseWindowY + st.pedidoProg * (topWindowY - baseWindowY);

    const showAxis = (st.pedidoProg > 0.01 && !st.enRegreso) || resaltar;
    axisLine.visible = showAxis;
    if (showAxis) {
      const topY = resaltar ? topWindowY : lambdaAxisY;
      axisPos[0] = winX;
      axisPos[1] = baseWindowY;
      axisPos[2] = axisZ;
      axisPos[3] = winX;
      axisPos[4] = topY;
      axisPos[5] = axisZ;
      axisGeo.attributes.position.needsUpdate = true;
    }

    const st0 = resaltar ? 1 : st.estaciones[0];
    const st1 = resaltar ? 1 : st.estaciones[1];
    const st2 = resaltar ? 1 : st.estaciones[2];
    const stVals = [st0, st1, st2];

    stationTraces.forEach((tr, sIdx) => {
      const v = stVals[sIdx];
      tr.line.visible = v > 0.02;
      tr.mat.opacity = v * 0.92;
    });

    for (let i = 0; i < total; i++) {
      const c = cells[i];
      const f = c.floor;
      const pCasa = st.casasProg[f];
      const pApil = st.apiladoProg[f];
      const pPitch = st.techoPitched[f];
      const pPuerta = st.puertaCasa[f];
      const pRet = st.regresoPorPiso[f];

      // 1) SER: piel hexagonal continua respirando (100 % periódica en 12 s)
      const th = c.sTheta + (c.isLambda ? Math.sin(faseCiclo * 2) * 0.08 : sphereSpin);
      const wave = 0.03 * Math.sin(c.sPhi * 5 + th * 2 - faseCiclo * 4);
      const rS = sphereR * breath * (1 + wave) + (c.isLambda ? 0.11 : 0);
      const sx = Math.sin(c.sPhi) * Math.sin(th) * rS;
      const sy = Math.cos(c.sPhi) * rS + sphereCenterY;
      const sz = Math.sin(c.sPhi) * Math.cos(th) * rS;

      vNormal.set(sx, sy - sphereCenterY, sz).normalize();
      vLook.set(sx + vNormal.x, sy + vNormal.y, sz + vNormal.z);
      mRot.lookAt(vLook, vPos.set(sx, sy, sz), vUp);
      qSphere.setFromRotationMatrix(mRot);

      // 3) EDIFICIO de 5 pisos horizontales claros + encaje de medio hexágono en piso 4
      const snapOffset = f === 4 ? st.offsetMedioHex : 0;
      const bx = c.lx + snapOffset;
      const by = groundY + 0.32 + f * floorH + c.ly;
      const bz = c.lz;

      let px;
      let py;
      let pz;
      let archMix;

      if (st.enRegreso) {
        // Regreso directo edificio -> esfera por bandas curvas (corona primero), dejando aire al centro
        const startX = c.isLambda ? winX : bx;
        const startY = c.isLambda ? topWindowY : by;
        const startZ = c.isLambda ? axisZ + 0.04 : bz;

        const arcOut = Math.sin(pRet * Math.PI);
        if (c.isLambda) {
          // La λ escarlata regresa por delante (hacia la cámara +X,+Y,+Z), nunca oculta
          const pLam = st.regreso;
          const arcLam = Math.sin(pLam * Math.PI);
          px = startX + (sx - startX) * pLam + arcLam * 0.45;
          py = startY + (sy - startY) * pLam + arcLam * 0.06;
          pz = startZ + (sz - startZ) * pLam + arcLam * 0.52;
          archMix = 1 - pLam;
        } else {
          // Bandas curvas expandiéndose radialmente en X/Z (aire libre en el centro sin salir por arriba)
          px = startX + (sx - startX) * pRet + vNormal.x * arcOut * 0.44;
          py = startY + (sy - startY) * pRet;
          pz = startZ + (sz - startZ) * pRet + vNormal.z * arcOut * 0.44;
          archMix = 1 - pRet;
        }
        eArch.set(c.rx, c.ry, c.rz);
        qArch.setFromEuler(eArch);
        qFinal.copy(qArch).slerp(qSphere, c.isLambda ? st.regreso : pRet);
      } else {
        // 2) CUATRO CASAS (f=1..4) con faldones cerrados + puerta, y núcleo plano (f=0) en el suelo
        const hOff = houseOffsets[f];
        const houseScale = f === 0 ? 0.68 : 0.62;
        const flatY = f === 0 ? c.ly * 0.12 : c.ly * houseScale;
        const lxCasa = c.face === 'roof' && pPitch > 0.001
          ? c.lx + (c.lxPitched - c.lx) * pPitch
          : c.lx;
        const hx = hOff.x + lxCasa * houseScale + st.tironLateral[f];
        let hy = hOff.y + flatY + st.saltoGlitchY[f];
        const hz = hOff.z + c.lz * houseScale;
        let pitchTilt = 0;

        if (c.face === 'roof' && pPitch > 0.001) {
          hy += c.ridgeHeight * houseScale * pPitch;
          pitchTilt = c.slopeSide * 0.62 * pPitch;
        }

        const cx = hx + (bx - hx) * pApil;
        const cy = hy + (by - hy) * pApil;
        const cz = hz + (bz - hz) * pApil;

        px = sx + (cx - sx) * pCasa;
        py = sy + (cy - sy) * pCasa;
        pz = sz + (cz - sz) * pCasa;
        archMix = pCasa;

        // LA λ escarlata única viaja por el eje vertical (6.0–10.0 s) sin duplicarse
        if (c.isLambda && (st.pedidoProg > 0.001 || resaltar)) {
          const ejeY = resaltar ? topWindowY : lambdaAxisY;
          const mixAxis = resaltar ? 1 : st.ejeAlineado;
          px = px + (winX - px) * mixAxis;
          py = py + (ejeY - py) * mixAxis;
          pz = pz + ((axisZ + 0.04) - pz) * mixAxis;
        }

        const rxArch = f === 0 && pApil < 0.99 ? c.rx + (-Math.PI / 2 - c.rx) * (1 - pApil) : c.rx;
        // Con rx=-90°, la inclinación del faldón va en Y (normal inclinada, sin girar la ficha en su plano)
        eArch.set(rxArch, c.ry + pitchTilt, c.rz);
        qArch.setFromEuler(eArch);
        qFinal.copy(qSphere).slerp(qArch, pCasa);
      }

      if (pointer.strength > 0.01) {
        const dx = px - pointer.x * 2.2;
        const dy = py - pointer.y * 2.0;
        const dist = Math.hypot(dx, dy);
        if (dist < 1.15) {
          const k = (1 - dist / 1.15) * pointer.strength * 0.3;
          dummy.rotation.setFromQuaternion(qFinal);
          dummy.rotation.y += dx * k;
          dummy.rotation.x -= dy * k;
          qFinal.setFromEuler(dummy.rotation);
        }
      }

      // Escala: en el ser, hexágonos continuos; en faldones de techo, paneles cerrados sin huecos blancos
      const scaleSer = c.isLambda ? 1.55 : 1.32;
      if (c.face === 'roof') {
        const sxArq = 2.02 + 0.34 * pPitch;
        const syArq = 2.42 + 0.18 * pPitch;
        const sxF = scaleSer + (sxArq - scaleSer) * archMix;
        const syF = scaleSer + (syArq - scaleSer) * archMix;
        dummy.scale.set(sxF, syF, 1);
      } else {
        const scaleArq = c.isLambda ? 1.38 : 1.0;
        const scaleFinal = scaleSer + (scaleArq - scaleSer) * archMix;
        dummy.scale.setScalar(scaleFinal);
      }

      dummy.position.set(px, py, pz);
      dummy.quaternion.copy(qFinal);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      const stationGlow =
        f === 1 ? st0 : f === 2 ? st1 : f === 4 ? st2 : st.ejeAlineado * 0.45;

      if (c.isLambda) {
        tmpInk.copy(colScarlet);
        tmpBg.copy(colWhite);
      } else if (c.face === 'right') {
        tmpBg.copy(colSkinBg).lerp(colPlumDeep, archMix);
        tmpInk.copy(colViolet).lerp(colLavender, archMix);
        if (stationGlow > 0.05 && c.row === 1) {
          tmpInk.lerp(colScarlet, stationGlow * 0.72);
        }
      } else if (c.face === 'roof') {
        tmpBg.copy(colSkinBg).lerp(colRoof, archMix);
        tmpInk.copy(colPlum).lerp(colViolet, archMix * 0.65);
        // Rojo de tejado solo mientras es casa independiente (se retira antes de encajar en 5.0 s)
        const roofRed = pPitch * (1 - pApil);
        if (roofRed > 0.05) {
          tmpBg.lerp(colRoofHouse, roofRed * 0.92);
          tmpInk.lerp(colWhite, roofRed * 0.92);
        }
      } else {
        tmpBg.copy(colSkinBg).lerp(colWhite, archMix);
        tmpInk.copy(f % 2 === 0 ? colPlum : colViolet);
        if (c.isDoor && pPuerta > 0.1) {
          tmpBg.lerp(colScarlet, pPuerta * 0.92);
          tmpInk.lerp(colWhite, pPuerta * 0.92);
        } else if (stationGlow > 0.05 && c.row === 1) {
          // Franja activada conserva un trazo escarlata nítido hasta 10 s
          tmpInk.lerp(colScarlet, stationGlow * (c.isWindow ? 1.0 : 0.75));
          tmpBg.lerp(colLavender, stationGlow * (c.isWindow ? 0.55 : 0.22));
        } else if (c.isWindow && (st.ejeAlineado > 0.05 || resaltar)) {
          tmpInk.lerp(colScarlet, st.ejeAlineado * 0.4);
          tmpBg.lerp(colLavender, st.ejeAlineado * 0.25);
        }
      }

      inkAttr.setXYZ(i, tmpInk.r, tmpInk.g, tmpInk.b);
      bgAttr.setXYZ(i, tmpBg.r, tmpBg.g, tmpBg.b);
      hexAttr.setX(i, 1 - archMix);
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
    footGeo.dispose();
    footMat.dispose();
    slabGeo.dispose();
    slabMat.dispose();
    axisGeo.dispose();
    axisMat.dispose();
    stationTraces.forEach((tr) => {
      tr.geo.dispose();
      tr.mat.dispose();
    });
    hexShellGeos.forEach((g) => g.dispose());
    hexShellMats.forEach((m) => m.dispose());
  }

  return {
    duracion: ARIS_DURACION,
    tiempoEstatico: ARIS_TIEMPO_ESTATICO,
    scene,
    camera,
    update,
    resize,
    setPointer,
    dispose,
  };
}
