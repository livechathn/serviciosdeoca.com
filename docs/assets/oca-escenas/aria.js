/**
 * Escena ARIA · Parte 1C («La piel se vuelve arquitectura» — Casa, 9 s).
 * Conservación total de la materia (172 celdas-glifo en un único InstancedMesh):
 *   0.0–1.5 s : El ser de piel hexagonal regular respira (la λ escarlata vive en su piel frontal).
 *   1.5–3.5 s : Pliegue hacia dentro como papel (sin glitch ni rebote): paredes, frontón triangular
 *               cerrado, faldón trasero y última arista del tejado asentada sobre los muros cerrando
 *               justo sobre la λ en la ventana.
 *   3.5–5.0 s : Recorrido del pedido (λ) dando la vuelta a la casa (ruta oculta detrás de la casa).
 *   5.0–7.0 s : Casa quieta (encuadre final de maqueta).
 *   7.0–9.0 s : Regreso suave por curvas al ser respirando (cierre C∞ exacto 9 -> 0, <2 px).
 */

export const ARIA_DURACION = 9;
export const ARIA_TIEMPO_ESTATICO = 6.0;
const OMEGA_CICLO = (Math.PI * 2) / ARIA_DURACION;

const GLYPHS = '01λ{}<>/+=:.*AB57';
const GLYPH_LAMBDA = 2; // 'λ'

// 48 fachada izq (+Z, 8×6) + 12 frontón triangular (+Z) + 48 fachada der (+X, 8×6) + 64 techo (8×8) = 172
export const ARIA_TOTAL_GLIFOS = 48 + 12 + 48 + 64;

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smooth(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function easeInOutCubic(x) {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Evaluador determinista de fases de ARIA en t ∈ [0, 9].
 */
export function evaluarEstadoAria(tRaw) {
  const t = ((tRaw % ARIA_DURACION) + ARIA_DURACION) % ARIA_DURACION;
  const enRegreso = t >= 7.0;
  const regreso = smooth(7.0, 9.0, t);

  const plieguePared = enRegreso
    ? 1 - easeInOutCubic(clamp01((t - 7.3) / 1.65))
    : easeInOutCubic(clamp01((t - 1.5) / 1.35));
  const pliegueTechoA = enRegreso
    ? 1 - easeInOutCubic(clamp01((t - 7.12) / 1.78))
    : easeInOutCubic(clamp01((t - 2.0) / 1.15));
  const pliegueTechoB = enRegreso
    ? 1 - easeInOutCubic(clamp01((t - 7.0) / 1.85))
    : easeInOutCubic(clamp01((t - 2.35) / 1.15));

  const recorridoProg =
    t < 3.5 ? 0 : t <= 5.0 ? easeInOutCubic((t - 3.5) / 1.5) : t <= 7.0 ? 1 : 0;

  const apagar = 1 - smooth(7.0, 7.22, t);
  const ventanaEncendida = Math.max(smooth(3.32, 3.5, t) * 0.72, smooth(4.75, 5.0, t)) * apagar;
  const rutaVisible = smooth(3.48, 3.62, t) * apagar;

  const hexMix = 1 - Math.max(plieguePared, pliegueTechoA, pliegueTechoB);

  let fase = 'respira';
  if (t >= 1.5 && t < 3.5) fase = 'pliegue';
  else if (t >= 3.5 && t < 5.0) fase = 'recorrido';
  else if (t >= 5.0 && t < 7.0) fase = 'quietud';
  else if (t >= 7.0) fase = 'regreso';

  return {
    t,
    fase,
    enRegreso,
    regreso,
    hexMix,
    plieguePared,
    pliegueTechoA,
    pliegueTechoB,
    recorridoProg,
    ventanaEncendida,
    rutaVisible,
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
        vec3 seamCol = vec3(0.82, 0.035, 0.169);
        vec3 base = mix(vBg, seamCol, hexEdge * 0.52);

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

export function construirEscenaAria(THREE, atlas, compacto) {
  const scene = new THREE.Scene();

  const halfHBase = 2.32;
  const camera = new THREE.OrthographicCamera(-halfHBase, halfHBase, halfHBase, -halfHBase, 0.1, 40);
  camera.position.set(10, 8.165, 10);
  camera.lookAt(0, -0.1, 0);

  const root = new THREE.Group();
  scene.add(root);

  const groundY = -1.1;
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
  const gridMat = new THREE.PointsMaterial({ color: 0xd5c0cc, size: compacto ? 2.6 : 3.2, sizeAttenuation: false });
  root.add(new THREE.Points(gridGeo, gridMat));

  // Circuito perimetral escarlata alrededor de la casa (oculto detrás de la casa gracias al núcleo opaco)
  const trackR = 1.44;
  const trackY = groundY + 0.02;
  const trackPts = [
    new THREE.Vector3(-trackR, trackY, trackR),
    new THREE.Vector3(trackR, trackY, trackR),
    new THREE.Vector3(trackR, trackY, -trackR),
    new THREE.Vector3(-trackR, trackY, -trackR),
    new THREE.Vector3(-trackR, trackY, trackR),
  ];
  const trackGeo = new THREE.BufferGeometry().setFromPoints(trackPts);
  const trackMat = new THREE.LineBasicMaterial({ color: 0xd1092b, transparent: true, opacity: 0.0 });
  const trackLine = new THREE.Line(trackGeo, trackMat);
  trackLine.visible = false;
  root.add(trackLine);

  // Dimensiones de la casa (alero asentado exacto sobre los muros: ridgePeak = halfW * tan(roofSlopeAngle))
  const halfW = 0.78;
  const wallH = 1.08;
  const eaveY = groundY + wallH;
  const roofSlopeAngle = 0.62;
  const ridgePeak = halfW * Math.tan(roofSlopeAngle);

  // Núcleo interior opaco (oculta el tramo trasero de la ruta roja tras la casa; oculto en el ser)
  const coreGeo = new THREE.BoxGeometry(halfW * 1.94, wallH * 0.98, halfW * 1.94);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xfcfafc, depthWrite: true });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.position.set(0, groundY + wallH * 0.5, 0);
  coreMesh.visible = false;
  root.add(coreMesh);

  // Tres anillos hexagonales exteriores del ser inicial
  const hexShellGroup = new THREE.Group();
  const hexShellGeos = [];
  const hexShellMats = [];
  for (let ring = 0; ring < 3; ring++) {
    const pts = [];
    const r = 1.08 + ring * 0.18;
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI * 2 + ring * 0.16;
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({
      color: ring === 0 ? 0xd1092b : 0x53245f,
      transparent: true,
      opacity: 0.32 - ring * 0.06,
    });
    const line = new THREE.Line(g, m);
    line.rotation.set(-0.55 + ring * 0.1, Math.PI / 4 + ring * 0.12, 0);
    hexShellGroup.add(line);
    hexShellGeos.push(g);
    hexShellMats.push(m);
  }
  const sphereCenterY = 0.05;
  hexShellGroup.position.set(0, sphereCenterY, 0);
  root.add(hexShellGroup);

  // Geometría cuadrada 1:1 para que todos los hexágonos del ser sean regulares
  const cellBase = 0.195;
  const geo = new THREE.PlaneGeometry(cellBase, cellBase);
  const wallCols = 8;
  const wallRows = 6;
  const stepCol = (halfW * 2) / wallCols; // 0.195
  const stepRow = wallH / wallRows;       // 0.18

  const total = ARIA_TOTAL_GLIFOS;
  const glyphs = new Float32Array(total);
  const inks = new Float32Array(total * 3);
  const bgs = new Float32Array(total * 3);
  const hexMixes = new Float32Array(total);
  const badges = new Float32Array(total);

  const cells = [];
  let idx = 0;

  // 1) Fachada frontal izquierda (+Z, 8×6 = 48)
  for (let r = 0; r < wallRows; r++) {
    for (let c = 0; c < wallCols; c++) {
      const lx = -halfW + (c + 0.5) * stepCol;
      const ly = groundY + (r + 0.5) * stepRow;
      const lz = halfW;
      const isDoor = c >= 5 && c <= 6 && r <= 2;
      const isWindow = c >= 2 && c <= 3 && r >= 3 && r <= 4;
      cells.push({
        idx,
        face: 'front',
        group: 'wall',
        lx,
        ly,
        lz,
        rx: 0,
        ry: 0,
        rz: 0,
        sxArq: 1.04,
        syArq: (stepRow / cellBase) * 1.05,
        isDoor,
        isWindow,
        isLambda: false,
      });
      idx++;
    }
  }

  // 2) Frontón triangular frontal (+Z, 6 + 4 + 2 = 12 glifos claros reutilizados de la piel)
  const gableRows = [
    { count: 6, yFrac: 0.18, halfSpan: halfW * 0.72 },
    { count: 4, yFrac: 0.48, halfSpan: halfW * 0.44 },
    { count: 2, yFrac: 0.76, halfSpan: halfW * 0.18 },
  ];
  for (const gr of gableRows) {
    const stepG = (gr.halfSpan * 2) / gr.count;
    for (let c = 0; c < gr.count; c++) {
      const lx = -gr.halfSpan + (c + 0.5) * stepG;
      const ly = eaveY + ridgePeak * gr.yFrac;
      cells.push({
        idx,
        face: 'gable',
        group: 'wall',
        lx,
        ly,
        lz: halfW,
        rx: 0,
        ry: 0,
        rz: 0,
        sxArq: 1.08,
        syArq: 0.94,
        isDoor: false,
        isWindow: false,
        isLambda: false,
      });
      idx++;
    }
  }

  // 3) Fachada frontal derecha (+X, 8×6 = 48)
  for (let r = 0; r < wallRows; r++) {
    for (let c = 0; c < wallCols; c++) {
      const lx = halfW;
      const ly = groundY + (r + 0.5) * stepRow;
      const lz = halfW - (c + 0.5) * stepCol;
      cells.push({
        idx,
        face: 'right',
        group: 'wall',
        lx,
        ly,
        lz,
        rx: 0,
        ry: Math.PI / 2,
        rz: 0,
        sxArq: 1.04,
        syArq: (stepRow / cellBase) * 1.05,
        isDoor: false,
        isWindow: false,
        isLambda: false,
      });
      idx++;
    }
  }

  // 4) Techo a dos aguas asentado sobre los muros (alero toca exacto el borde del muro en |lx|=halfW)
  const cosS = Math.cos(roofSlopeAngle);
  const tanS = Math.tan(roofSlopeAngle);
  const roofOverhang = 0.88;
  const slopeLen = (halfW + 0.12) / cosS; // 0.12 de alero sobresaliendo limpio
  const stepSlope = slopeLen / 4;
  for (let rz = 0; rz < 8; rz++) {
    const lz = -roofOverhang + (rz + 0.5) * ((roofOverhang * 2) / 8);
    for (let rx = 0; rx < 8; rx++) {
      const slopeSide = rx < 4 ? -1 : 1;
      const localStep = rx < 4 ? 3.5 - rx : rx - 3.5; // 0.5..3.5 desde la cumbrera al alero
      const sDist = localStep * stepSlope;
      const lx = slopeSide * sDist * cosS;
      // ly = eaveY + halfW*tan(angle) - |lx|*tan(angle): en |lx|=halfW toca exacto eaveY!
      const ly = eaveY + ridgePeak - Math.abs(lx) * tanS + 0.015;
      cells.push({
        idx,
        face: 'roof',
        group: slopeSide < 0 ? 'roofB' : 'roofA',
        lx,
        ly,
        lz,
        rx: -Math.PI / 2,
        ry: slopeSide * roofSlopeAngle,
        rz: 0,
        sxArq: 1.48,
        syArq: 1.24,
        isDoor: false,
        isWindow: false,
        isLambda: false,
      });
      idx++;
    }
  }

  const lambdaCell = cells.find((c) => c.face === 'front' && c.isWindow);
  if (lambdaCell) lambdaCell.isLambda = true;

  // Red hexagonal regular en la esfera (172 celdas distribuidas por Fibonacci/latitud uniforme)
  const sphereR = 1.28;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < total; i++) {
    const cell = cells[i];
    const yNorm = 1 - ((i + 0.5) / total) * 2;
    const phi = Math.acos(Math.max(-0.96, Math.min(0.96, yNorm)));
    const theta = (i * goldenAngle) % (Math.PI * 2);

    if (cell.isLambda) {
      cell.sPhi = Math.PI * 0.46;
      cell.sTheta = Math.PI * 0.25;
      glyphs[i] = GLYPH_LAMBDA;
      badges[i] = 1.0;
    } else {
      cell.sPhi = phi;
      cell.sTheta = theta;
      let g = (i * 5 + 1) % GLYPHS.length;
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
  const colWhite = new THREE.Color('#fcfafc');
  const colLavender = new THREE.Color('#e6d5ef');
  const colSkinBg = new THREE.Color('#fcf7fa');
  const colWinWarm = new THREE.Color('#ffe0e6');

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

  function puntoEnCircuito(u) {
    const seg = u * 4;
    const i = Math.min(3, Math.floor(seg));
    const f = seg - i;
    const a = trackPts[i];
    const b = trackPts[i + 1];
    return [a.x + (b.x - a.x) * f, trackY + 0.14, a.z + (b.z - a.z) * f];
  }

  function update(tRaw, opts = {}) {
    const resaltar = Boolean(opts.resaltarRecorrido);
    const st = evaluarEstadoAria(tRaw);
    const t = st.t;

    pointer.strength += ((pointer.active ? 1 : 0) - pointer.strength) * 0.16;

    const faseCiclo = t * OMEGA_CICLO;
    const breath = 1 + 0.03 * Math.sin(faseCiclo * 4);
    const sphereSpin = Math.sin(faseCiclo) * 0.36;

    hexShellGroup.visible = st.hexMix > 0.04;
    if (hexShellGroup.visible) {
      hexShellGroup.scale.setScalar(breath * (0.78 + 0.22 * st.hexMix));
      hexShellGroup.rotation.y = sphereSpin * 0.7;
      hexShellMats.forEach((m, rIdx) => {
        m.opacity = (0.32 - rIdx * 0.06) * st.hexMix;
      });
    }

    // Núcleo opaco visible solo cuando la casa está plegada (oculta el tramo trasero de la ruta roja)
    coreMesh.visible = st.plieguePared > 0.78;
    if (coreMesh.visible) {
      coreMesh.scale.setScalar(smooth(0.78, 0.96, st.plieguePared));
    }

    const rVis = resaltar ? 1 : st.rutaVisible;
    trackLine.visible = rVis > 0.02;
    trackMat.opacity = rVis * 0.88;

    const winGlow = resaltar ? 1 : st.ventanaEncendida;

    for (let i = 0; i < total; i++) {
      const c = cells[i];
      const pFold =
        c.group === 'roofB' ? st.pliegueTechoB : c.group === 'roofA' ? st.pliegueTechoA : st.plieguePared;

      const th = c.sTheta + (c.isLambda ? Math.sin(faseCiclo * 2) * 0.06 : sphereSpin);
      const wave = 0.028 * Math.sin(c.sPhi * 5 + th * 2 - faseCiclo * 3);
      const rS = sphereR * breath * (1 + wave) + (c.isLambda ? 0.1 : 0);
      const sx = Math.sin(c.sPhi) * Math.sin(th) * rS;
      const sy = Math.cos(c.sPhi) * rS + sphereCenterY;
      const sz = Math.sin(c.sPhi) * Math.cos(th) * rS;

      vNormal.set(sx, sy - sphereCenterY, sz).normalize();
      vLook.set(sx + vNormal.x, sy + vNormal.y, sz + vNormal.z);
      mRot.lookAt(vLook, vPos.set(sx, sy, sz), vUp);
      qSphere.setFromRotationMatrix(mRot);

      const arcOut = Math.sin(pFold * Math.PI) * 0.22;
      let px = sx + (c.lx - sx) * pFold + vNormal.x * arcOut;
      let py = sy + (c.ly - sy) * pFold;
      let pz = sz + (c.lz - sz) * pFold + vNormal.z * arcOut + (c.isLambda ? 0.035 * pFold : 0);

      if (c.isLambda && !st.enRegreso && st.recorridoProg > 0.001 && st.recorridoProg < 0.999) {
        const [tx, ty, tz] = puntoEnCircuito(st.recorridoProg);
        const blend = Math.sin(st.recorridoProg * Math.PI);
        const w = Math.min(1, blend * 4.5);
        px = px + (tx - px) * w;
        py = py + (ty - py) * w;
        pz = pz + (tz - pz) * w;
      } else if (c.isLambda && st.enRegreso) {
        const arcLam = Math.sin(st.regreso * Math.PI);
        px += arcLam * 0.32;
        pz += arcLam * 0.42;
      }

      eArch.set(c.rx, c.ry, c.rz);
      qArch.setFromEuler(eArch);
      qFinal.copy(qSphere).slerp(qArch, pFold);

      if (pointer.strength > 0.01) {
        const dx = px - pointer.x * 2.2;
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

      // Hexágonos 1:1 regulares en el ser; ajuste proporcional limpio al plegar en paredes/techo
      const scaleSer = c.isLambda ? 1.55 : 1.32;
      const sxFinal = scaleSer + ((c.isLambda ? 1.35 : c.sxArq) - scaleSer) * pFold;
      const syFinal = scaleSer + ((c.isLambda ? 1.35 : c.syArq) - scaleSer) * pFold;
      dummy.scale.set(sxFinal, syFinal, 1);

      dummy.position.set(px, py, pz);
      dummy.quaternion.copy(qFinal);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (c.isLambda) {
        tmpInk.copy(colScarlet);
        tmpBg.copy(colWhite);
      } else if (c.face === 'roof') {
        tmpBg.copy(colSkinBg).lerp(colScarlet, pFold);
        tmpInk.copy(colPlum).lerp(colWhite, pFold);
      } else if (c.face === 'right') {
        tmpBg.copy(colSkinBg).lerp(colPlumDeep, pFold);
        tmpInk.copy(colScarlet).lerp(colLavender, pFold);
      } else {
        tmpBg.copy(colSkinBg).lerp(colWhite, pFold);
        tmpInk.copy(colPlum);
        if (c.isDoor) {
          tmpBg.lerp(colScarlet, pFold * 0.94);
          tmpInk.lerp(colWhite, pFold * 0.94);
        } else if (c.isWindow && winGlow > 0.05) {
          tmpBg.lerp(colWinWarm, winGlow * 0.95);
          tmpInk.lerp(colScarlet, winGlow);
        }
      }

      inkAttr.setXYZ(i, tmpInk.r, tmpInk.g, tmpInk.b);
      bgAttr.setXYZ(i, tmpBg.r, tmpBg.g, tmpBg.b);
      hexAttr.setX(i, 1 - pFold);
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
    camera.top = halfHBase;
    camera.bottom = -halfHBase;
    camera.updateProjectionMatrix();
  }

  function dispose() {
    mesh.dispose();
    geo.dispose();
    mat.dispose();
    coreGeo.dispose();
    coreMat.dispose();
    gridGeo.dispose();
    gridMat.dispose();
    trackGeo.dispose();
    trackMat.dispose();
    hexShellGeos.forEach((g) => g.dispose());
    hexShellMats.forEach((m) => m.dispose());
  }

  return {
    duracion: ARIA_DURACION,
    tiempoEstatico: ARIA_TIEMPO_ESTATICO,
    scene,
    camera,
    update,
    resize,
    setPointer,
    dispose,
  };
}
