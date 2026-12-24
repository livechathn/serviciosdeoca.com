/**
 * Prototipo ARIS · Parte 1C («La piel se vuelve arquitectura»).
 * Ciclo exacto de 12 s con conservación total de la materia (290 celdas-glifo):
 *   0.0–1.5 s : El ser de piel hexagonal respira (la λ escarlata vive en su piel frontal).
 *   1.5–3.0 s : Cuatro franjas se deslizan lateralmente a destiempo (un tirón corto por franja)
 *               y se pliegan en cuatro casas con techo a dos aguas alrededor de un núcleo bajo.
 *   3.0–4.0 s : Pausa de 1 s para contar claramente los cuatro techos.
 *   4.0–6.0 s : El núcleo forma la planta baja y las cuatro casas se apilan de abajo arriba;
 *               cada techo se aplana para recibir la siguiente. La última llega desplazada
 *               medio hexágono y encaja en 6.0 s: las cinco ventanas forman un solo eje vertical.
 *   6.0–8.0 s : La λ escarlata sube por ese eje y enciende tres estaciones (cotizar, facturar, despachar).
 *   8.0–10.0 s: Edificio quieto (encuadre final de maqueta).
 *  10.0–12.0 s: El eje se curva y recoge los pisos de vuelta al ser respirando.
 *
 * Sin copias, sin fundidos ni destellos.
 */

export const ARIS_DURACION = 12;
export const ARIS_TIEMPO_ESTATICO = 8.8;
const OMEGA_CICLO = (Math.PI * 2) / ARIS_DURACION;

const GLYPHS = '01λ{}<>/+=:.*AB57';
const GLYPH_LAMBDA = 2; // 'λ'

// 5 pisos (0 = núcleo/planta baja, 1..4 = las cuatro casas que se apilan)
// Cada piso: 21 glifos fachada izquierda (+Z) + 21 fachada derecha (+X) + 16 techo (+Y) = 58
export const ARIS_TOTAL_GLIFOS = 5 * 58; // 290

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
 * Exportado para verificación en pruebas y control por fotograma.
 */
export function evaluarEstadoAris(tRaw) {
  const t = ((tRaw % ARIS_DURACION) + ARIS_DURACION) % ARIS_DURACION;

  // Regreso suave 10–12 s (0 en arquitectura, 1 de vuelta al ser)
  const regreso = smooth(10.0, 12.0, t);

  // Desfase y formación de 4 casas (1.5–3.0 s) con un tirón corto escalonado por franja
  const casasProg = [0, 1, 2, 3, 4].map((f) => {
    if (f === 0) return easeInOutCubic(clamp01((t - 1.55) / 1.1)) * (1 - regreso);
    const inicio = 1.5 + (f - 1) * 0.22;
    return easeOutCubic(clamp01((t - inicio) / 0.82)) * (1 - regreso);
  });

  // Un solo tirón lateral corto por franja al arrancar el desfase (cero parpadeos)
  const tironLateral = [0, 1, 2, 3, 4].map((f) => {
    if (f === 0) return 0;
    const inicio = 1.5 + (f - 1) * 0.22;
    const u = clamp01((t - inicio) / 0.34);
    const pulso = Math.sin(u * Math.PI);
    const dir = f % 2 === 1 ? 1 : -1;
    return pulso * dir * 0.28 * (1 - regreso);
  });

  // Apilado de abajo arriba (4.0–5.65 s) + corrección de medio hexágono en casa 4 (5.65–6.0 s)
  const apiladoProg = [0, 1, 2, 3, 4].map((f) => {
    if (f === 0) return easeInOutCubic(clamp01((t - 4.0) / 0.45)) * (1 - regreso);
    const inicio = 4.15 + (f - 1) * 0.34;
    const dur = f === 4 ? 0.45 : 0.48;
    return easeInOutCubic(clamp01((t - inicio) / dur)) * (1 - regreso);
  });

  // Cada techo a dos aguas (1 = inclinado en casa, 0 = plano para recibir el piso superior)
  const techoPitched = [0, 1, 2, 3, 4].map((f) => {
    if (f === 0) return 0;
    const aparece = casasProg[f];
    // Se aplana justo antes de recibir la casa siguiente (o al coronar el edificio)
    const aplanaInicio = f < 4 ? 4.18 + (f - 1) * 0.34 : 5.35;
    const aplana = easeInOutCubic(clamp01((t - aplanaInicio) / 0.38));
    return aparece * (1 - aplana) * (1 - regreso);
  });

  // Desplazamiento de medio hexágono en la última casa (piso 4) que encaja de golpe en 5.82–6.0 s
  let offsetMedioHex = 0;
  if (t >= 4.0 && t < 6.0) {
    const llega = easeOutCubic(clamp01((t - 5.15) / 0.42));
    const encaje = easeInOutCubic(clamp01((t - 5.76) / 0.22));
    offsetMedioHex = llega * (1 - encaje) * 0.34;
  }

  // Eje vertical de 5 ventanas alineado en 6.0–10.2 s
  const ejeAlineado = smooth(5.92, 6.0, t) * (1 - smooth(10.0, 10.55, t));

  // Recorrido del pedido (λ escarlata) subiendo por el eje (6.0–8.0 s)
  const pedidoProg = t < 6.0 ? 0 : t <= 8.0 ? easeInOutCubic((t - 6.0) / 2.0) : t <= 10.0 ? 1 : 1 - smooth(10.0, 10.7, t);

  // Tres estaciones encendidas en orden: Cotizar (piso 1), Facturar (piso 2–3), Despachar (piso 4)
  const estaciones = [
    clamp01((pedidoProg - 0.16) / 0.14),
    clamp01((pedidoProg - 0.52) / 0.14),
    clamp01((pedidoProg - 0.86) / 0.12),
  ];

  // Mezcla de piel hexagonal (1 = ser, 0 = arquitectura)
  const arquiGlobal = Math.max(casasProg[1], casasProg[2], casasProg[3], casasProg[4]);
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
    hexMix,
    casasProg,
    tironLateral,
    apiladoProg,
    techoPitched,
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
        // Margen interior para que el glifo respire dentro de su celda
        vec2 inner = clamp((uv - 0.12) / 0.76, 0.0, 1.0);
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
        float dHex = sdHex(p, 0.86);
        float dBox = max(abs(p.x), abs(p.y)) - 0.94;
        float d = mix(dBox, dHex, vHexMix);

        if (d > 0.02) discard;

        // Contorno sutil de la celda (costura hexagonal en el ser, arista arquitectónica en edificio)
        float border = smoothstep(-0.11, -0.01, d);
        vec3 borderColor = mix(vInk, vec3(0.439, 0.145, 0.714), vHexMix * 0.45);
        vec3 base = mix(vBg, borderColor, border * mix(0.28, 0.42, vHexMix));

        // Glifo nítido en el centro de la celda
        float insideGlyph = step(0.12, vCellUv.x) * step(vCellUv.x, 0.88) * step(0.12, vCellUv.y) * step(vCellUv.y, 0.88);
        float mask = texture2D(uAtlas, vUv).a * insideGlyph;

        // Realce limpio para la λ escarlata (anillo fino, cero destello)
        if (vBadge > 0.5) {
          float ring = smoothstep(0.06, 0.0, abs(d + 0.08));
          base = mix(base, vec3(0.82, 0.035, 0.169), ring * 0.85);
        }

        vec3 finalCol = mix(base, vInk, clamp(mask * 1.15, 0.0, 1.0));
        gl_FragColor = vec4(finalCol, 0.98);
      }
    `,
  });
}

export function construirEscenaAris(THREE, atlas, compacto) {
  const scene = new THREE.Scene();

  // Cámara isométrica fija (sin zoom entre escenas)
  const frustum = 5.4;
  const camera = new THREE.OrthographicCamera(-frustum, frustum, frustum, -frustum, 0.1, 40);
  camera.position.set(10, 8.165, 10);
  camera.lookAt(0, 0.1, 0);

  const root = new THREE.Group();
  scene.add(root);

  // Rejilla isométrica sutil en el suelo (referencia de maqueta)
  const groundY = -1.68;
  const gridPts = [];
  for (let gx = -4; gx <= 4; gx++) {
    for (let gz = -4; gz <= 4; gz++) {
      if (Math.abs(gx) + Math.abs(gz) <= 6) {
        gridPts.push(gx * 0.42, groundY, gz * 0.42);
      }
    }
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
  const gridMat = new THREE.PointsMaterial({ color: 0xcab9d6, size: compacto ? 2.5 : 3.2, sizeAttenuation: false });
  const groundDots = new THREE.Points(gridGeo, gridMat);
  root.add(groundDots);

  // Huella perimetral sutil del suelo (rombo isométrico)
  const footprint = 1.48;
  const footGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-footprint, groundY, -footprint),
    new THREE.Vector3(footprint, groundY, -footprint),
    new THREE.Vector3(footprint, groundY, footprint),
    new THREE.Vector3(-footprint, groundY, footprint),
    new THREE.Vector3(-footprint, groundY, -footprint),
  ]);
  const footMat = new THREE.LineBasicMaterial({ color: 0x7025b6, transparent: true, opacity: 0.32 });
  const footLine = new THREE.Line(footGeo, footMat);
  root.add(footLine);

  // Línea escarlata del eje vertical de las 5 ventanas (solo visible cuando sube el pedido)
  const axisX = 0.0;
  const axisZ = 0.88;
  const floorH = 0.64;
  const axisGeo = new THREE.BufferGeometry();
  const axisPos = new Float32Array(6);
  axisGeo.setAttribute('position', new THREE.BufferAttribute(axisPos, 3));
  const axisMat = new THREE.LineBasicMaterial({ color: 0xd1092b, transparent: true, opacity: 0.92 });
  const axisLine = new THREE.Line(axisGeo, axisMat);
  axisLine.visible = false;
  root.add(axisLine);

  // Geometría única de las 290 celdas-glifo (conservación total de la materia)
  const total = ARIS_TOTAL_GLIFOS;
  const geo = new THREE.PlaneGeometry(0.24, 0.24);
  const glyphs = new Float32Array(total);
  const inks = new Float32Array(total * 3);
  const bgs = new Float32Array(total * 3);
  const hexMixes = new Float32Array(total);
  const badges = new Float32Array(total);

  // Posiciones de las 4 casas alrededor del núcleo bajo (t = 3–4 s)
  const houseOffsets = [
    { x: 0.0, y: groundY + 0.32, z: 0.0 },      // 0: núcleo bajo central
    { x: -1.42, y: groundY + 0.34, z: 1.02 },   // 1: casa SW (frontal izquierda)
    { x: 1.42, y: groundY + 0.34, z: 1.02 },    // 2: casa SE (frontal derecha)
    { x: -1.35, y: groundY + 0.34, z: -1.18 },  // 3: casa NW (trasera izquierda)
    { x: 1.35, y: groundY + 0.34, z: -1.18 },   // 4: casa NE (trasera derecha, encaja al final)
  ];

  // Construcción determinista de las 290 celdas (misma identidad siempre)
  const cells = [];
  const wallCols = 7;
  const wallRows = 3;
  const halfW = 0.82;
  const stepCol = (halfW * 2) / (wallCols - 1);
  const stepRow = floorH / wallRows;

  // Índices en la esfera hexagonal (Fibonacci / bandas horizontales para desfase limpio por franja)
  const sphereR = 1.46;

  let idx = 0;
  for (let floor = 0; floor < 5; floor++) {
    // 1) Fachada frontal izquierda (+Z, iluminada, blanco con tinta ciruela/violeta)
    for (let r = 0; r < wallRows; r++) {
      for (let c = 0; c < wallCols; c++) {
        const lx = -halfW + c * stepCol;
        const ly = (r - 1) * stepRow;
        const lz = halfW;
        const isWindow = c === 3 && r === 1;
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
          isLambda: false,
          col: c,
          row: r,
        });
        idx++;
      }
    }
    // 2) Fachada frontal derecha (+X, sombra ciruela profunda con tinta lavanda clara)
    for (let r = 0; r < wallRows; r++) {
      for (let c = 0; c < wallCols; c++) {
        const lx = halfW;
        const ly = (r - 1) * stepRow;
        const lz = halfW - c * stepCol;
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
          isLambda: false,
          col: c,
          row: r,
        });
        idx++;
      }
    }
    // 3) Techo (+Y, 4×4 = 16 celdas: a dos aguas en casa, plano en edificio)
    for (let rz = 0; rz < 4; rz++) {
      for (let rx = 0; rx < 4; rx++) {
        const lx = -0.62 + rx * 0.413;
        const lz = -0.62 + rz * 0.413;
        const ly = floorH * 0.5;
        const slopeSide = rx < 2 ? -1 : 1; // vertiente izquierda/derecha del tejado a dos aguas
        const ridgeHeight = (1 - Math.abs(lx) / 0.85) * 0.44;
        cells.push({
          idx,
          floor,
          face: 'roof',
          lx,
          ly,
          lz,
          rx: -Math.PI / 2,
          ry: 0,
          rz: 0,
          slopeSide,
          ridgeHeight,
          isWindow: false,
          isLambda: false,
          col: rx,
          row: rz,
        });
        idx++;
      }
    }
  }

  // Elegir la celda ventana de planta baja (floor 0, front, c=3, r=1) como LA λ escarlata única
  const lambdaCell = cells.find((c) => c.floor === 0 && c.isWindow);
  if (lambdaCell) lambdaCell.isLambda = true;

  // Asignar posición esférica hexagonal (franja por piso) e identidad de glifo fija
  const perFloor = 58;
  for (let i = 0; i < total; i++) {
    const cell = cells[i];
    const localIdx = i % perFloor;
    // Franja vertical en la esfera: piso 0 en el centro-frente, pisos 1..4 en bandas ordenadas
    const bandOrder = [2, 3, 1, 4, 0][cell.floor];
    const phiMin = 0.24 + bandOrder * 0.52;
    const phi = phiMin + ((localIdx % 5) / 5) * 0.42;
    const theta = ((Math.floor(localIdx / 5) + (localIdx % 2) * 0.5) / 12) * Math.PI * 2;

    if (cell.isLambda) {
      // Colocar la λ escarlata mirando directo a la cámara isométrica (+X, +Y, +Z) en la piel frontal
      cell.sPhi = Math.PI * 0.44;
      cell.sTheta = Math.PI * 0.25;
      glyphs[i] = GLYPH_LAMBDA;
      badges[i] = 1.0;
    } else {
      cell.sPhi = phi;
      cell.sTheta = theta;
      // Evitar saturar de λ para que la λ escarlata reine en lectura
      let g = (i * 5 + 3) % GLYPHS.length;
      if (g === GLYPH_LAMBDA && i % 9 !== 0) g = (g + 1) % GLYPHS.length;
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

  // Paleta exacta de DISEÑO.md (blanco, ciruela #53245f, violeta #7025b6, escarlata #d1092b)
  const colScarlet = new THREE.Color('#d1092b');
  const colPlum = new THREE.Color('#53245f');
  const colPlumDeep = new THREE.Color('#351745');
  const colViolet = new THREE.Color('#7025b6');
  const colWhite = new THREE.Color('#fcfafc');
  const colRoof = new THREE.Color('#f4edf7');
  const colLavender = new THREE.Color('#e6d5ef');
  const colSkinBg = new THREE.Color('#f8f3fa');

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

  // Estado del puntero para inclinación local sutil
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

    // Suavizado del contacto del puntero
    pointer.strength += ((pointer.active ? 1 : 0) - pointer.strength) * 0.16;

    // Fases estrictamente periódicas en 12 s (múltiplos enteros de 2π/12) para cierre C∞ en 12 -> 0
    const faseCiclo = t * OMEGA_CICLO;
    const breath = 1 + 0.032 * Math.sin(faseCiclo * 5);
    const sphereSpin = Math.sin(faseCiclo) * 0.42;

    // Posición en el eje vertical para la λ escarlata (6.0–10.0 s)
    const baseWindowY = groundY + 0.34;
    const topWindowY = groundY + 0.34 + 4 * floorH;
    const lambdaAxisY = baseWindowY + st.pedidoProg * (topWindowY - baseWindowY);

    // Eje escarlata visible cuando sube el pedido o en modo resaltar estático
    const showAxis = st.pedidoProg > 0.01 || resaltar;
    axisLine.visible = showAxis;
    if (showAxis) {
      const topY = resaltar ? topWindowY : lambdaAxisY;
      axisPos[0] = axisX;
      axisPos[1] = baseWindowY;
      axisPos[2] = axisZ;
      axisPos[3] = axisX;
      axisPos[4] = topY;
      axisPos[5] = axisZ;
      axisGeo.attributes.position.needsUpdate = true;
    }

    // Estaciones activas (cotizar = piso 1, facturar = piso 2/3, despachar = piso 4)
    const st0 = resaltar ? 1 : st.estaciones[0];
    const st1 = resaltar ? 1 : st.estaciones[1];
    const st2 = resaltar ? 1 : st.estaciones[2];

    for (let i = 0; i < total; i++) {
      const c = cells[i];
      const f = c.floor;
      const pCasa = st.casasProg[f];
      const pApil = st.apiladoProg[f];
      const pPitch = st.techoPitched[f];

      // 1) Posición y orientación en el SER (piel hexagonal respirando, 100% periódica en 12 s)
      const th = c.sTheta + (c.isLambda ? Math.sin(faseCiclo * 2) * 0.08 : sphereSpin);
      const wave = 0.035 * Math.sin(c.sPhi * 5 + th * 2 - faseCiclo * 4);
      const rS = sphereR * breath * (1 + wave) + (c.isLambda ? 0.1 : 0);
      const sx = Math.sin(c.sPhi) * Math.sin(th) * rS;
      const sy = Math.cos(c.sPhi) * rS + 0.25;
      const sz = Math.sin(c.sPhi) * Math.cos(th) * rS;

      vNormal.set(sx, sy - 0.25, sz).normalize();
      vLook.set(sx + vNormal.x, sy + vNormal.y, sz + vNormal.z);
      mRot.lookAt(vLook, vPos.set(sx, sy, sz), vUp);
      qSphere.setFromRotationMatrix(mRot);

      // 2) Posición en las 4 CASAS (alrededor del núcleo bajo)
      const hOff = houseOffsets[f];
      const houseScale = f === 0 ? 0.78 : 0.66;
      let hx = hOff.x + c.lx * houseScale + st.tironLateral[f];
      let hy = hOff.y + c.ly * houseScale;
      let hz = hOff.z + c.lz * houseScale;
      let pitchTilt = 0;

      if (c.face === 'roof' && pPitch > 0.001) {
        hy += c.ridgeHeight * houseScale * pPitch;
        pitchTilt = c.slopeSide * 0.44 * pPitch;
      }

      // 3) Posición en el EDIFICIO de 5 pisos (apilado sobre planta baja + encaje medio hexágono)
      const snapOffset = f === 4 ? st.offsetMedioHex : 0;
      let bx = c.lx + snapOffset;
      let by = groundY + 0.34 + f * floorH + c.ly;
      let bz = c.lz;

      // Curvatura del eje al regresar al ser (10–12 s)
      const curvePull = st.regreso > 0.001 ? Math.sin(st.regreso * Math.PI) * 0.42 * (f - 2) * 0.3 : 0;

      // Interpolación continua: ser -> casas -> edificio
      const cx = hx + (bx - hx) * pApil;
      const cy = hy + (by - hy) * pApil;
      const cz = hz + (bz - hz) * pApil;

      let px = sx + (cx - sx) * pCasa + curvePull;
      let py = sy + (cy - sy) * pCasa;
      let pz = sz + (cz - sz) * pCasa;

      // Si es LA λ escarlata: viaja por el eje vertical (6.0–10.0 s) sin duplicarse
      if (c.isLambda && (st.pedidoProg > 0.001 || resaltar)) {
        const ejeY = resaltar ? topWindowY : lambdaAxisY;
        const mixAxis = resaltar ? 1 : st.ejeAlineado;
        px = px + (axisX - px) * mixAxis;
        py = py + (ejeY - py) * mixAxis;
        pz = pz + ((axisZ + 0.06) - pz) * mixAxis;
      }

      // Orientación arquitectónica exacta de cada cara (gira con su cara)
      eArch.set(c.rx, c.ry, c.rz + pitchTilt);
      qArch.setFromEuler(eArch);
      qFinal.copy(qSphere).slerp(qArch, pCasa);

      // Inclinación local hacia el puntero (solo celdas cercanas)
      if (pointer.strength > 0.01) {
        const dx = px - pointer.x * 2.8;
        const dy = py - pointer.y * 2.4;
        const dist = Math.hypot(dx, dy);
        if (dist < 1.25) {
          const k = (1 - dist / 1.25) * pointer.strength * 0.32;
          dummy.rotation.setFromQuaternion(qFinal);
          dummy.rotation.y += dx * k;
          dummy.rotation.x -= dy * k;
          qFinal.setFromEuler(dummy.rotation);
        }
      }

      // Escala limpia (la λ escarlata destaca ligeramente para seguimiento ocular inmediato)
      const baseScale = c.isLambda ? 1.38 : 0.92 + 0.14 * pApil;

      dummy.position.set(px, py, pz);
      dummy.quaternion.copy(qFinal);
      dummy.scale.setScalar(baseScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      // Colores y transición de piel hexagonal -> arquitectura (cero fundidos)
      const archMix = pCasa;
      const stationGlow =
        f === 1 ? st0 : f === 2 || f === 3 ? st1 : f === 4 ? st2 : (st.ejeAlineado * 0.6);

      if (c.isLambda) {
        tmpInk.copy(colScarlet);
        tmpBg.copy(colWhite);
      } else if (c.face === 'right') {
        // Cara sombreada: ciruela profunda con glifos lavanda
        tmpBg.copy(colSkinBg).lerp(colPlumDeep, archMix);
        tmpInk.copy(colViolet).lerp(colLavender, archMix);
        if (stationGlow > 0.05 && c.row === 1 && c.col === 3) {
          tmpInk.lerp(colScarlet, stationGlow * 0.85);
        }
      } else if (c.face === 'roof') {
        tmpBg.copy(colSkinBg).lerp(colRoof, archMix);
        tmpInk.copy(colPlum).lerp(colViolet, archMix * 0.65);
        if (pPitch > 0.15) {
          // Techo inclinado de las 4 casas ligeramente más vivo para contarlas al instante
          tmpBg.lerp(colLavender, pPitch * 0.55);
          tmpInk.lerp(colScarlet, pPitch * 0.35);
        }
      } else {
        // Fachada frontal izquierda iluminada
        tmpBg.copy(colSkinBg).lerp(colWhite, archMix);
        tmpInk.copy(f % 2 === 0 ? colPlum : colViolet);
        if (c.isWindow && (st.ejeAlineado > 0.05 || resaltar)) {
          // Ventanas alineadas del eje + encendido progresivo de las 3 estaciones
          const winLit = Math.max(st.ejeAlineado * 0.35, stationGlow);
          tmpInk.lerp(colScarlet, winLit);
          tmpBg.lerp(colLavender, winLit * 0.45);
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
    const halfH = 3.15;
    camera.left = -halfH * aspect;
    camera.right = halfH * aspect;
    camera.top = halfH;
    camera.bottom = -halfH;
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
    axisGeo.dispose();
    axisMat.dispose();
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
