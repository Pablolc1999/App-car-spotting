// Hiperdeportivo 3D de la pantalla de acceso: silueta inspirada en el Apollo Project EVO
// (morro afilado, burbuja central, aletas traseras y puertas de mariposa abiertas),
// modelado con geometría propia. Se gira en horizontal arrastrando el dedo.
import * as T from '../vendor/three-r187.min.js';

const RED = 0xff2020, BODY = 0x16161b, DARK = 0x0a0a0c;

// Superficie "lofteada": une secciones transversales (mismo nº de puntos) a lo largo de X.
function loft(sections) {
  const pos = [];
  const n = sections[0].pts.length;
  const P = (s, i) => [s.x, s.pts[i][1], s.pts[i][0]];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let k = 0; k < sections.length - 1; k++) {
    const A = sections[k], B = sections[k + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(P(A, i), P(B, i), P(B, j));
      tri(P(A, i), P(B, j), P(A, j));
    }
  }
  // tapas delantera y trasera (abanico desde el centro)
  for (const [S, flip] of [[sections[0], 1], [sections.at(-1), -1]]) {
    const c = [S.x, S.pts.reduce((a, p) => a + p[1], 0) / n, 0];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      flip > 0 ? tri(c, P(S, j), P(S, i)) : tri(c, P(S, i), P(S, j));
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// Sección: ancho w, suelo b, hombro sh, cresta del aleta/guardabarros pk, centro c.
function sec(x, w, b, sh, pk, c) {
  const m = (pk + c) / 2;
  const r = [[0, b], [w * 0.88, b], [w, b + 0.09], [w, sh], [w * 0.8, pk], [w * 0.5, m], [0, c]];
  const l = r.slice(1, -1).reverse().map(([z, y]) => [-z, y]);
  return { x, pts: [...r.slice(0, -1), r.at(-1), ...l] };
}

function edges(geo, mat, angle = 28) { return new T.LineSegments(new T.EdgesGeometry(geo, angle), mat); }

function buildCar() {
  const car = new T.Group();
  const body = new T.MeshStandardMaterial({ color: BODY, metalness: 0.55, roughness: 0.32, flatShading: true, side: T.DoubleSide });
  const dark = new T.MeshStandardMaterial({ color: DARK, metalness: 0.3, roughness: 0.6, flatShading: true });
  const glass = new T.MeshStandardMaterial({ color: 0x2a0508, metalness: 0.9, roughness: 0.08, emissive: 0x200000 });
  const line = new T.LineBasicMaterial({ color: RED });
  const glow = new T.MeshBasicMaterial({ color: RED });

  // carrocería principal (x positivo = morro)
  const shell = loft([
    sec(2.32, 0.42, 0.13, 0.17, 0.19, 0.16),
    sec(2.05, 0.86, 0.10, 0.33, 0.38, 0.24),
    sec(1.85, 1.02, 0.10, 0.52, 0.58, 0.27),
    sec(1.62, 1.10, 0.11, 0.70, 0.78, 0.33),
    sec(1.20, 1.08, 0.11, 0.66, 0.72, 0.40),
    sec(0.70, 0.86, 0.12, 0.46, 0.50, 0.48),
    sec(0.05, 0.80, 0.12, 0.44, 0.52, 0.56),
    sec(-0.60, 1.04, 0.12, 0.66, 0.76, 0.60),
    sec(-1.10, 1.12, 0.13, 0.76, 0.86, 0.60),
    sec(-1.60, 1.12, 0.15, 0.76, 0.84, 0.60),
    sec(-1.95, 1.04, 0.19, 0.70, 0.76, 0.56),
    sec(-2.30, 0.82, 0.27, 0.60, 0.62, 0.52),
  ]);
  car.add(new T.Mesh(shell, body), edges(shell, line));

  // burbuja de la cabina
  const canopyG = new T.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const canopy = new T.Mesh(canopyG, glass);
  canopy.scale.set(1.2, 0.44, 0.46); canopy.position.set(0.35, 0.5, 0);
  car.add(canopy);
  const canopyLines = edges(canopyG, line, 40); canopyLines.scale.copy(canopy.scale); canopyLines.position.copy(canopy.position);
  car.add(canopyLines);

  // aletas traseras (las cuchillas del EVO)
  const finS = new T.Shape();
  finS.moveTo(-0.5, 0); finS.lineTo(-1.95, 0); finS.lineTo(-2.4, 0.55); finS.lineTo(-1.7, 0.28); finS.lineTo(-1.1, 0.1); finS.closePath();
  const finG = new T.ExtrudeGeometry(finS, { depth: 0.05, bevelEnabled: false });
  for (const z of [0.72, -0.77]) {
    const f = new T.Mesh(finG, body); f.position.set(0, 0.8, z); f.rotation.x = z > 0 ? -0.12 : 0.12;
    const fl = edges(finG, line); fl.position.copy(f.position); fl.rotation.copy(f.rotation);
    car.add(f, fl);
  }
  // espina central
  const spineS = new T.Shape();
  spineS.moveTo(-0.5, 0); spineS.lineTo(-2.2, 0); spineS.lineTo(-2.0, 0.22); spineS.closePath();
  const spineG = new T.ExtrudeGeometry(spineS, { depth: 0.04, bevelEnabled: false });
  const spine = new T.Mesh(spineG, body); spine.position.set(0, 0.58, -0.02);
  const spl = edges(spineG, line); spl.position.copy(spine.position);
  car.add(spine, spl);

  // luces: cuchillas delanteras y barra trasera
  for (const z of [0.55, -0.55]) {
    const l = new T.Mesh(new T.BoxGeometry(0.42, 0.025, 0.05), glow);
    l.position.set(2.0, 0.3, z); l.rotation.y = z > 0 ? -0.5 : 0.5; l.rotation.z = -0.18;
    car.add(l);
  }
  const tail = new T.Mesh(new T.BoxGeometry(0.04, 0.03, 1.5), glow);
  tail.position.set(-2.31, 0.52, 0); car.add(tail);

  // difusor y splitter
  const split = new T.Mesh(new T.BoxGeometry(0.5, 0.03, 1.3), dark); split.position.set(2.05, 0.08, 0); car.add(split);
  const diff = new T.Mesh(new T.BoxGeometry(0.4, 0.18, 1.5), dark); diff.position.set(-2.15, 0.2, 0); car.add(diff);

  // puertas de mariposa abiertas
  const doorS = new T.Shape();
  doorS.moveTo(0, 0); doorS.lineTo(-1.25, -0.02); doorS.lineTo(-1.15, -0.34); doorS.lineTo(-0.55, -0.46); doorS.lineTo(0.05, -0.3); doorS.closePath();
  const win = new T.Path();
  win.moveTo(-0.12, -0.05); win.lineTo(-1.05, -0.07); win.lineTo(-0.95, -0.24); win.lineTo(-0.2, -0.22); win.closePath();
  doorS.holes.push(win);
  const doorG = new T.ExtrudeGeometry(doorS, { depth: 0.035, bevelEnabled: false });
  for (const side of [1, -1]) {
    const pivot = new T.Group();
    pivot.position.set(1.0, 0.7, 0.44 * side);
    pivot.rotation.z = -0.5;            // la parte trasera sube (componente de tijera)
    const swing = new T.Group();
    swing.rotation.x = -1.95 * side;    // gira sobre la bisagra superior: hacia arriba y hacia fuera
    const d = new T.Mesh(doorG, body); d.position.z = side > 0 ? 0 : -0.035;
    const dl = edges(doorG, line); dl.position.copy(d.position);
    swing.add(d, dl); pivot.add(swing);
    car.add(pivot);
  }

  // ruedas
  const tireG = new T.CylinderGeometry(0.35, 0.35, 0.28, 28); tireG.rotateX(Math.PI / 2);
  const rimG = new T.CylinderGeometry(0.26, 0.26, 0.29, 10); rimG.rotateX(Math.PI / 2);
  const hubG = new T.CylinderGeometry(0.035, 0.035, 0.3, 8); hubG.rotateX(Math.PI / 2);
  const tireM = new T.MeshStandardMaterial({ color: 0x050506, roughness: 0.9 });
  const rimM = new T.MeshStandardMaterial({ color: 0x45454e, metalness: 0.85, roughness: 0.3, flatShading: true });
  for (const [x, z] of [[1.42, 1.0], [1.42, -1.0], [-1.38, 1.04], [-1.38, -1.04]]) {
    const w = new T.Group(); w.position.set(x, 0.35, z);
    w.add(new T.Mesh(tireG, tireM), new T.Mesh(rimG, rimM), edges(rimG, line, 20), new T.Mesh(hubG, glow));
    const cal = new T.Mesh(new T.BoxGeometry(0.16, 0.2, 0.06), glow); cal.position.set(-0.12, 0.08, z > 0 ? -0.05 : 0.05);
    w.add(cal);
    car.add(w);
  }
  return car;
}

export function mountHero(el) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  el.innerHTML = '';
  el.appendChild(renderer.domElement);

  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(30, 1, 0.1, 50);
  scene.add(new T.HemisphereLight(0xffffff, 0x220000, 0.9));
  const key = new T.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 4); scene.add(key);
  const rim = new T.DirectionalLight(RED, 3.5); rim.position.set(-4, 2, -3); scene.add(rim);
  const under = new T.PointLight(RED, 2.5, 5); under.position.set(0, -0.2, 0); scene.add(under);

  // suelo: halo rojo y anillo
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,32,32,.55)'); grd.addColorStop(.45, 'rgba(120,0,0,.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const halo = new T.Mesh(new T.PlaneGeometry(6.5, 6.5), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }));
  halo.rotation.x = -Math.PI / 2; halo.position.y = 0.002; scene.add(halo);
  const ring = new T.Mesh(new T.RingGeometry(2.75, 2.8, 96), new T.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.7 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.004; scene.add(ring);

  const car = buildCar();
  car.rotation.y = -0.6;
  scene.add(car);

  function size() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    const d = Math.max(5.6, 4.9 / (2 * Math.tan(T.MathUtils.degToRad(15)) * cam.aspect));
    cam.position.set(0, d * 0.3, d); cam.lookAt(0, 0.45, 0);
    cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(size); ro.observe(el); size();

  // arrastre horizontal con inercia
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let vel = 0, dragging = false, lastX = 0, lastMove = 0, raf = 0;
  el.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; vel = 0; el.setPointerCapture(e.pointerId); el.classList.add('grab'); });
  el.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX; lastX = e.clientX;
    car.rotation.y += dx * 0.012; vel = dx * 0.012; lastMove = performance.now();
  });
  const up = () => { dragging = false; el.classList.remove('grab'); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  function frame() {
    raf = requestAnimationFrame(frame);
    if (!el.isConnected || !el.offsetParent) return;      // pantalla oculta: no dibujar
    if (!dragging) {
      vel *= 0.94;
      car.rotation.y += vel;
      if (!still && performance.now() - lastMove > 2500 && Math.abs(vel) < 0.002) car.rotation.y += 0.004;
    }
    renderer.render(scene, cam);
  }
  frame();
  return { stop() { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); } };
}
