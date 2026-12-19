import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CATALOG, buildFurniture, disposeGroup } from "./furniture.js";
import * as M from "./model.js";

const $ = id => document.getElementById(id);
const KEY = "room.data";

/* ---------- 상태 ---------- */
let data = null;
try { data = M.cleanData(JSON.parse(localStorage.getItem(KEY))); } catch (e) {}
data = data || M.sampleData();
const room = () => data.rooms.find(r => r.id === data.current);
const plan = () => room().plans.find(p => p.id === room().active);
const items = () => plan().items;
let selectedId = null, view = "3d", showDist = true, compareId = null, history = [];
const selected = () => items().find(i => i.id === selectedId);

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { toast("저장하지 못했습니다. 백업을 내보내 주세요."); }
}
function remember() {
  history.push(JSON.stringify(items()));
  if (history.length > 60) history.shift();
}
let toastTimer;
function toast(text) {
  $("toast").textContent = text;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 2600);
}

/* ---------- 3D 기본 ---------- */
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 100);

/* 가구 끌기를 먼저 처리해야 하므로 OrbitControls 보다 앞서 등록 */
canvas.addEventListener("pointerdown", onDown);
const controls = new OrbitControls(camera, canvas);
let dirty = true;
const redraw = () => (dirty = true);
controls.addEventListener("change", redraw);

function floorTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const x = c.getContext("2d");
  let seed = 3;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 2; col++) {
      const left = col * 340 + (row % 3) * 115;
      x.fillStyle = `hsl(32, ${34 + rand() * 8}%, ${62 + rand() * 8}%)`;
      x.fillRect(left, row * 64, 340, 64);
      x.fillStyle = "rgba(80,50,20,.28)";
      x.fillRect(left, row * 64, 2, 64);
    }
    x.fillStyle = "rgba(80,50,20,.28)";
    x.fillRect(0, row * 64, 512, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.6, 0.6);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
const MAT = {
  floor: std("#ffffff", { map: floorTexture(), roughness: 0.6 }), wall: std("#f4f1ea"), trim: std("#d5cec0"),
  door: std("#c9a780", { roughness: 0.55 }), frame: std("#fdfcf9"), knob: std("#9a9da3", { metalness: 0.9, roughness: 0.3 }),
  glass: std("#bfe0f5", { transparent: true, opacity: 0.45, roughness: 0.05, emissive: "#3a5566" })
};

function wallGroup(wall, openings, poly) {
  const dx = wall.bx - wall.ax, dz = wall.bz - wall.az, len = Math.hypot(dx, dz), [nx, nz] = M.inward(wall, poly);
  const g = new THREE.Group(), stub = new THREE.Group(), T = 0.08;
  const angle = Math.atan2(-dz, dx);
  for (const part of [g, stub]) {
    part.position.set(wall.ax - nx * T / 2, 0, wall.az - nz * T / 2);
    part.rotation.y = angle;
  }
  const side = Math.sign(nx * Math.sin(angle) + nz * Math.cos(angle)) || 1; /* 로컬 z 중 방 안쪽 */
  const piece = (parent, x0, x1, y0, y1, material, depth = T, z = 0) => {
    if (x1 - x0 < 0.005 || y1 - y0 < 0.005) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, depth), material);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
  };
  let cursor = -T / 2;
  for (const o of [...openings].sort((a, b) => a.t - b.t)) {
    const x0 = Math.max(0, o.t - o.w / 2), x1 = Math.min(len, o.t + o.w / 2), y0 = o.sill, y1 = Math.min(wall.h, o.sill + o.h);
    piece(g, cursor, x0, 0, wall.h, MAT.wall);
    piece(g, x0, x1, 0, y0, MAT.wall);
    piece(g, x0, x1, y1, wall.h, MAT.wall);
    for (const [a, b, c, d] of [[x0, x0 + 0.05, y0, y1], [x1 - 0.05, x1, y0, y1], [x0, x1, y1 - 0.05, y1], [x0, x1, y0, y0 + 0.04]])
      if (o.kind === "window" || c > y0 || b - a < 0.06) piece(g, a, b, c, d, MAT.frame, T + 0.03);
    if (o.kind === "window") {
      piece(g, x0 + 0.05, x1 - 0.05, y0 + 0.04, y1 - 0.05, MAT.glass, 0.01);
      piece(g, o.t - 0.018, o.t + 0.018, y0, y1, MAT.frame, 0.05);
    } else {
      piece(g, x0 + 0.05, x1 - 0.05, 0, y1 - 0.05, MAT.door, 0.045);
      piece(g, x1 - 0.17, x1 - 0.09, 0.98, 1.01, MAT.knob, 0.04, side * 0.045);
    }
    cursor = Math.max(cursor, x1);
  }
  piece(g, cursor, len + T / 2, 0, wall.h, MAT.wall);
  piece(stub, -T / 2, len + T / 2, 0, 0.05, MAT.trim, T + 0.002);
  return { g, stub, mx: (wall.ax + wall.bx) / 2, mz: (wall.az + wall.bz) / 2, nx, nz };
}

function buildScene(roomData, list) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#e9e6e0");
  const poly = M.floorPolygon(roomData.walls);
  const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 2);

  scene.add(new THREE.HemisphereLight("#ffffff", "#8d8577", 1.7));
  const sun = new THREE.DirectionalLight("#fff3df", 1.5);
  sun.position.set(cx + size * 0.4, 7, cz + size * 0.55);
  sun.target.position.set(cx, 0, cz);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = size * 0.8 + 1;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 20 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), MAT.floor);
  floor.receiveShadow = true;
  scene.add(floor);

  const walls = roomData.walls.map((w, i) => wallGroup(w, roomData.openings.filter(o => o.wall === i), poly));
  walls.forEach(w => scene.add(w.g, w.stub));

  const built = { scene, poly, walls, groups: new Map(), cx, cz, size };
  list.forEach(it => addGroup(built, it, list));
  return built;
}
function place(group, it, list) {
  group.position.set(it.x, M.elevation(it, list), it.z);
  group.rotation.y = it.rot;
}
function addGroup(built, it, list) {
  const g = buildFurniture(it);
  place(g, it, list);
  built.scene.add(g);
  built.groups.set(it.id, g);
}
function destroy(built) {
  if (!built) return;
  disposeGroup(built.scene);
  built.scene.traverse(o => o.shadow && o.shadow.dispose());
}

let main = null, other = null;
const overlay = new THREE.Group(); /* 선택 테두리와 치수선 */

function rebuild() {
  destroy(main);
  destroy(other);
  main = buildScene(room().room, items());
  main.scene.add(overlay);
  const cmp = compareId && room().plans.find(p => p.id === compareId);
  other = cmp ? buildScene(room().room, cmp.items) : null;
  refresh();
}

/* 위치가 바뀐 뒤: 가구 위치, 선택 표시, 치수, 패널 */
function refresh() {
  items().forEach(it => main.groups.get(it.id) && place(main.groups.get(it.id), it, items()));
  overlay.children.forEach(c => { c.geometry.dispose(); c.material.dispose(); });
  overlay.clear();
  $("labels").textContent = "";
  labels = [];
  const it = selected(), editing = view !== "walk" && !compareId;
  $("panel").hidden = !it || !editing;
  if (it && editing) {
    const issues = M.problems(it, items(), main.poly);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(it.w + 0.03, it.h + 0.02, it.d + 0.03)),
      new THREE.LineBasicMaterial({ color: issues.length ? "#e0293f" : "#2f5fd0" }));
    edges.position.set(it.x, M.elevation(it, items()) + it.h / 2, it.z);
    edges.rotation.y = it.rot;
    overlay.add(edges);
    if (showDist && !CATALOG[it.type].tabletop) {
      for (const c of M.clearances(it, items(), room().room.walls)) {
        if (c.dist < 0.01) continue;
        const a = new THREE.Vector3(c.from[0], 0.03, c.from[1]), b = new THREE.Vector3(c.to[0], 0.03, c.to[1]);
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: "#23262d", depthTest: false }));
        line.renderOrder = 2;
        overlay.add(line);
        const el = document.createElement("div");
        el.className = "dist";
        el.textContent = Math.round(c.dist * 100) + "cm";
        $("labels").appendChild(el);
        labels.push({ el, at: a.clone().lerp(b, 0.5) });
      }
    }
    $("itemName").textContent = it.name;
    for (const [id, v] of [["dimW", it.w], ["dimD", it.d], ["dimH", it.h]])
      if (document.activeElement !== $(id)) $(id).value = Math.round(v * 100);
    $("warn").textContent = issues.join(" · ");
    picker.value = it.color;
  }
  redraw();
}

/* ---------- 렌더 ---------- */
let labels = [];
function hideWalls(built) {
  for (const w of built.walls)
    w.g.visible = view === "walk" || (view === "3d" && (camera.position.x - w.mx) * w.nx + (camera.position.z - w.mz) * w.nz > 0);
}
function frame() {
  requestAnimationFrame(frame);
  walkStep();
  if (!dirty || !main) return;
  dirty = false;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return (dirty = true);
  renderer.setSize(w, h, false);
  const parts = other ? [[main, 0, w / 2], [other, w / 2, w / 2]] : [[main, 0, w]];
  renderer.setScissorTest(!!other);
  for (const [built, x, width] of parts) {
    camera.aspect = width / h;
    camera.updateProjectionMatrix();
    renderer.setViewport(x, 0, width, h);
    renderer.setScissor(x, 0, width, h);
    hideWalls(built);
    renderer.render(built.scene, camera);
  }
  for (const { el, at } of labels) {
    const p = at.clone().project(camera);
    el.hidden = p.z > 1;
    el.style.left = ((p.x + 1) / 2) * w + "px";
    el.style.top = ((1 - p.y) / 2) * h + "px";
  }
}
new ResizeObserver(redraw).observe(canvas);

/* ---------- 시점 ---------- */
const walk = { yaw: 0, pitch: -0.12, move: new Set(), target: null, last: 0 };
function setView(next) {
  view = next;
  if (view === "walk") { compareId = null; selectedId = null; }
  const { cx, cz, size } = main;
  controls.enabled = view !== "walk";
  controls.enableRotate = view === "3d";
  controls.touches = view === "top" ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.mouseButtons.LEFT = view === "top" ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  controls.minDistance = 1;
  controls.maxDistance = size * 7;
  controls.maxPolarAngle = view === "top" ? Math.PI : Math.PI / 2 - 0.08;
  camera.fov = view === "walk" ? 68 : view === "top" ? 24 : 45;
  const narrow = Math.max(1, 1.3 / Math.max(0.4, canvas.clientWidth / (canvas.clientHeight || 1)));
  if (view === "walk") {
    const start = [[cx, cz + size * 0.3], [cx, cz], ...main.poly.map(([x, z]) => [(x + cx) / 2, (z + cz) / 2])]
      .find(([x, z]) => canStand(x, z)) || [cx, cz];
    camera.position.set(start[0], 1.55, start[1]);
    walk.yaw = 0; walk.pitch = -0.15; walk.target = null;
    aim();
  } else {
    controls.target.set(cx, view === "top" ? 0 : 0.5, cz);
    if (view === "top") camera.position.set(cx, size * 2.9 * narrow, cz + 0.001);
    else camera.position.set(cx + size * 0.35 * narrow, size * 1.15 * narrow, cz + size * 1.15 * narrow);
    camera.lookAt(controls.target);
    controls.update();
  }
  syncUI();
  refresh();
}
function aim() {
  camera.rotation.set(walk.pitch, walk.yaw, 0, "YXZ");
  redraw();
}
function canStand(x, z) {
  return M.inside(main.poly, x, z) && M.wallDistance(room().room.walls, x, z) > 0.18 &&
    !items().some(i => M.solid(i) && i.h > 0.3 && M.inside(M.corners(i, 0.1), x, z));
}
function tryMove(dx, dz) {
  const p = camera.position;
  if (canStand(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; }
  else if (canStand(p.x + dx, p.z)) p.x += dx;
  else if (canStand(p.x, p.z + dz)) p.z += dz;
  else return false;
  redraw();
  return true;
}
function walkStep() {
  const now = performance.now(), dt = Math.min(0.05, (now - walk.last) / 1000);
  walk.last = now;
  if (view !== "walk") return;
  const speed = 1.3 * dt, fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
  for (const m of walk.move) {
    const [dx, dz] = m === "f" ? [fx, fz] : m === "b" ? [-fx, -fz] : m === "l" ? [fz, -fx] : [-fz, fx];
    tryMove(dx * speed, dz * speed);
  }
  if (walk.target && !walk.move.size) {
    const dx = walk.target.x - camera.position.x, dz = walk.target.z - camera.position.z, d = Math.hypot(dx, dz);
    if (d < 0.05 || !tryMove((dx / d) * Math.min(speed, d), (dz / d) * Math.min(speed, d))) walk.target = null;
  }
}

/* ---------- 터치 ---------- */
const ray = new THREE.Raycaster();
function rayFrom(ev) {
  const r = canvas.getBoundingClientRect();
  const width = other ? r.width / 2 : r.width;
  const x = (ev.clientX - r.left) % width;
  camera.aspect = width / r.height;
  camera.updateProjectionMatrix();
  ray.setFromCamera(new THREE.Vector2((x / width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera);
  return ray;
}
const onPlane = (ev, y) => rayFrom(ev).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3());
function pick(ev) {
  const hit = rayFrom(ev).intersectObjects([...main.groups.values()], true)[0];
  if (!hit) return null;
  let o = hit.object;
  while (o && !o.userData.itemId) o = o.parent;
  return o && { item: items().find(i => i.id === o.userData.itemId), point: hit.point };
}

let gesture = null;
function onDown(ev) {
  if (gesture || !main) { if (gesture) gesture.moved = true; return; }
  const g = gesture = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, lx: ev.clientX, ly: ev.clientY, moved: false, drag: null };
  if (view !== "walk" && !compareId) {
    const found = pick(ev);
    /* 러그는 선택한 뒤에만 끌어서, 바닥을 돌리는 동작을 방해하지 않게 한다 */
    if (found && (!CATALOG[found.item.type].flat || found.item.id === selectedId)) {
      controls.enabled = false;
      const p = onPlane(ev, found.point.y);
      if (p) g.drag = { item: found.item, y: found.point.y, dx: found.item.x - p.x, dz: found.item.z - p.z };
      selectedId = found.item.id;
      refresh();
    }
  }
}
addEventListener("pointermove", ev => {
  const g = gesture;
  if (!g || ev.pointerId !== g.id) return;
  if (!g.moved && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < 6) return;
  const first = !g.moved;
  g.moved = true;
  if (view === "walk") {
    walk.yaw += (ev.clientX - g.lx) * 0.005;
    walk.pitch = Math.max(-1.2, Math.min(1.2, walk.pitch + (ev.clientY - g.ly) * 0.004));
    aim();
  } else if (g.drag) {
    const p = onPlane(ev, g.drag.y);
    if (p) {
      if (first || !g.saved) { remember(); g.saved = true; }
      const it = g.drag.item;
      it.x = Math.round((p.x + g.drag.dx) * 100) / 100;
      it.z = Math.round((p.z + g.drag.dz) * 100) / 100;
      if (!CATALOG[it.type].tabletop) M.snapToWalls(it, room().room.walls, main.poly);
      refresh();
    }
  }
  g.lx = ev.clientX;
  g.ly = ev.clientY;
});
function onUp(ev) {
  const g = gesture;
  if (!g || ev.pointerId !== g.id) return;
  gesture = null;
  controls.enabled = view !== "walk";
  if (g.drag && g.moved) save();
  if (!g.moved && ev.type === "pointerup") {
    if (view === "walk") {
      const p = onPlane(ev, 0);
      if (p && M.inside(main.poly, p.x, p.z)) walk.target = p;
    } else if (!g.drag && !compareId) {
      const found = pick(ev);
      selectedId = found ? found.item.id : null;
      refresh();
    }
  }
}
addEventListener("pointerup", onUp);
addEventListener("pointercancel", onUp);

document.querySelectorAll("[data-move]").forEach(b => {
  b.addEventListener("pointerdown", e => { e.preventDefault(); walk.move.add(b.dataset.move); });
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(t, () => walk.move.delete(b.dataset.move));
});

/* ---------- 가구 편집 ---------- */
function change(fn, rebuildItem = false) {
  const it = selected();
  if (!it) return;
  remember();
  fn(it);
  if (rebuildItem) replaceGroup(it);
  save();
  refresh();
}
function replaceGroup(it) {
  const old = main.groups.get(it.id);
  if (old) { main.scene.remove(old); disposeGroup(old); }
  addGroup(main, it, items());
}
function freeSpot(it) {
  const t = controls.target;
  for (let r = 0; r < 60; r++) {
    const a = r * 2.4, d = 0.14 * Math.sqrt(r) * 2;
    it.x = Math.round((t.x + Math.cos(a) * d) * 100) / 100;
    it.z = Math.round((t.z + Math.sin(a) * d) * 100) / 100;
    if (M.inside(main.poly, it.x, it.z) && !M.problems(it, items(), main.poly).length) return;
  }
  it.x = main.cx;
  it.z = main.cz;
}
function add(type) {
  if (compareId) return toast("비교를 끄면 가구를 추가할 수 있습니다");
  remember();
  const it = M.makeItem(type);
  const under = CATALOG[type].tabletop && items().find(i => /desk|longtable|coffee|drawer/.test(i.type));
  if (under) { it.x = under.x; it.z = under.z; it.rot = under.rot; }
  else if (type === "tv") {
    const w = room().room.walls[0], [nx, nz] = M.inward(w, main.poly);
    it.x = (w.ax + w.bx) / 2 + nx * it.d / 2;
    it.z = (w.az + w.bz) / 2 + nz * it.d / 2;
    it.rot = Math.atan2(nx, nz);
  } else freeSpot(it);
  items().push(it);
  addGroup(main, it, items());
  selectedId = it.id;
  save();
  refresh();
}
for (const [type, c] of Object.entries(CATALOG)) {
  const b = document.createElement("button");
  b.textContent = "+ " + c.name;
  b.dataset.type = type;
  b.onclick = () => add(type);
  $("catalog").appendChild(b);
}
const turn = a => change(it => { it.rot = (it.rot + a) % (Math.PI * 2); });
$("rotL").onclick = () => turn(Math.PI / 12);
$("rotR").onclick = () => turn(-Math.PI / 12);
$("rot90").onclick = () => turn(-Math.PI / 2);
for (const [id, key, lo, hi] of [["dimW", "w", 5, 600], ["dimD", "d", 2, 600], ["dimH", "h", 1, 350]]) {
  $(id).onchange = function () {
    const v = Number(this.value);
    if (!v) return refresh();
    change(it => { it[key] = Math.min(hi, Math.max(lo, v)) / 100; }, true);
    this.value = Math.round(selected()[key] * 100);
  };
}
const picker = document.createElement("input");
picker.type = "color";
picker.onchange = () => change(it => { it.color = picker.value; }, true);
for (const color of ["#f1ede5", "#c49a6c", "#6b5646", "#3d4450", "#8fa8c9", "#7d8b76", "#c98f82", "#d2a447"]) {
  const b = document.createElement("button");
  b.style.background = color;
  b.setAttribute("aria-label", "색 " + color);
  b.onclick = () => change(it => { it.color = color; }, true);
  $("swatches").appendChild(b);
}
$("swatches").appendChild(picker);
$("dupBtn").onclick = () => {
  const src = selected();
  if (!src) return;
  remember();
  const it = { ...src, id: M.uid() };
  freeSpot(it);
  items().push(it);
  addGroup(main, it, items());
  selectedId = it.id;
  save();
  refresh();
};
$("delBtn").onclick = () => {
  if (!selected()) return;
  remember();
  plan().items = items().filter(i => i.id !== selectedId);
  selectedId = null;
  save();
  rebuild();
};
$("undoBtn").onclick = () => {
  if (!history.length) return toast("되돌릴 것이 없습니다");
  plan().items = JSON.parse(history.pop());
  if (!selected()) selectedId = null;
  save();
  rebuild();
};

/* ---------- 방·배치안 ---------- */
function options(select, list, value) {
  select.textContent = "";
  for (const x of list) {
    const o = document.createElement("option");
    o.value = x.id;
    o.textContent = x.name;
    select.appendChild(o);
  }
  select.value = value;
}
function syncUI() {
  options($("roomSel"), data.rooms, data.current);
  options($("planSel"), room().plans, room().active);
  const others = room().plans.filter(p => p.id !== room().active);
  options($("compareSel"), others, compareId);
  $("compareSel").hidden = $("divider").hidden = $("nameA").hidden = $("nameB").hidden = !compareId;
  if (compareId) {
    $("nameA").textContent = plan().name;
    $("nameB").textContent = room().plans.find(p => p.id === compareId).name;
  }
  $("compareBtn").classList.toggle("on", !!compareId);
  $("distBtn").classList.toggle("on", showDist);
  document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("on", b.dataset.view === view));
  $("pad").hidden = view !== "walk";
  $("catalog").hidden = view === "walk" || !!compareId;
}
/* 방이나 배치안이 바뀌면 선택·되돌리기 기록을 비우고 다시 그린다 */
function open(resetCamera) {
  selectedId = null;
  history = [];
  compareId = null;
  walk.move.clear();
  save();
  rebuild();
  if (resetCamera) setView(view);
  else { syncUI(); refresh(); }
}
$("roomSel").onchange = function () { data.current = this.value; open(true); };
$("planSel").onchange = function () { room().active = this.value; open(false); };
$("copyPlan").onclick = () => {
  const name = prompt("새 배치안 이름 (지금 배치를 복사합니다)", "배치안 " + (room().plans.length + 1));
  if (name === null) return;
  const copy = { id: M.uid(), name: name.trim() || "배치안", items: structuredClone(items()) };
  room().plans.push(copy);
  room().active = copy.id;
  open(false);
  toast("'" + copy.name + "'에서 자유롭게 바꿔 보세요");
};
$("renamePlan").onclick = () => {
  const name = prompt("배치안 이름", plan().name);
  if (!name || !name.trim()) return;
  plan().name = name.trim();
  save();
  syncUI();
};
$("deletePlan").onclick = () => {
  if (room().plans.length < 2) return toast("마지막 배치안은 지울 수 없습니다");
  if (!confirm("'" + plan().name + "' 배치안을 지울까요? 되돌릴 수 없습니다.")) return;
  room().plans = room().plans.filter(p => p.id !== room().active);
  room().active = room().plans[0].id;
  open(false);
};
$("compareBtn").onclick = () => {
  if (compareId) compareId = null;
  else {
    const next = room().plans.find(p => p.id !== room().active);
    if (!next) return toast("'새 배치안'을 하나 더 만든 뒤 비교할 수 있습니다");
    compareId = next.id;
    selectedId = null;
    if (view === "walk") setView("3d");
  }
  rebuild();
  syncUI();
};
$("compareSel").onchange = function () { compareId = this.value; rebuild(); syncUI(); };
$("distBtn").onclick = () => { showDist = !showDist; syncUI(); refresh(); };
document.querySelectorAll("[data-view]").forEach(b => (b.onclick = () => {
  const wasComparing = compareId;
  setView(b.dataset.view);
  if (wasComparing && !compareId) rebuild();
}));

/* ---------- 대화상자 ---------- */
document.querySelectorAll("[data-close]").forEach(b => (b.onclick = () => (b.closest(".overlay").hidden = true)));
for (const id of ["doorSide", "winSide"])
  for (const [v, n] of [[0, "위쪽 벽"], [1, "오른쪽 벽"], [2, "아래쪽 벽"], [3, "왼쪽 벽"], [-1, "없음"]]) $(id).add(new Option(n, v));
$("roomBtn").onclick = () => {
  const r = room(), rect = r.room.rect;
  $("rName").value = r.name;
  $("rectFields").hidden = !rect;
  $("scanNote").hidden = !!rect;
  if (rect) {
    $("rW").value = Math.round(rect.width * 100);
    $("rD").value = Math.round(rect.depth * 100);
    $("rH").value = Math.round(rect.height * 100);
    $("doorSide").value = rect.door.side; $("doorPos").value = Math.round(rect.door.pos * 100);
    $("winSide").value = rect.win.side; $("winPos").value = Math.round(rect.win.pos * 100);
  }
  $("roomDialog").hidden = false;
};
$("rApply").onclick = () => {
  const r = room();
  r.name = $("rName").value.trim() || r.name;
  if (r.room.rect) {
    const m = (id, lo, hi) => Math.min(hi, Math.max(lo, Number($(id).value) || lo)) / 100;
    const opening = side => ({ side: Number($(side + "Side").value), pos: Math.min(100, Math.max(0, Number($(side + "Pos").value) || 0)) / 100 });
    r.room = M.rectRoom(m("rW", 150, 1500), m("rD", 150, 1500), m("rH", 200, 500), opening("door"), opening("win"));
  }
  $("roomDialog").hidden = true;
  open(true);
};
function addRoom(name, geometry, list, planName) {
  const p = { id: M.uid(), name: planName, items: list };
  const r = { id: M.uid(), name, room: geometry, plans: [p], active: p.id };
  data.rooms.push(r);
  data.current = r.id;
}
$("rNew").onclick = () => {
  addRoom("새 방", M.rectRoom(3, 3.5, 2.4), [], "기본 배치");
  $("roomDialog").hidden = true;
  open(true);
  $("roomBtn").click();
};
$("rDelete").onclick = () => {
  if (data.rooms.length < 2) return toast("마지막 방은 지울 수 없습니다");
  if (!confirm("'" + room().name + "' 방과 그 배치안을 모두 지울까요? 되돌릴 수 없습니다.")) return;
  data.rooms = data.rooms.filter(r => r.id !== data.current);
  data.current = data.rooms[0].id;
  $("roomDialog").hidden = true;
  open(true);
};

/* ---------- 파일 ---------- */
$("fileBtn").onclick = () => ($("fileDialog").hidden = false);
$("importBtn").onclick = () => $("fileInput").click();
export function importJSON(json, fileName = "스캔한 방") {
  if (Array.isArray(json.rooms)) {
    const clean = M.cleanData(json);
    if (!clean) throw new Error("불러올 방이 없습니다");
    for (const r of clean.rooms) {
      r.id = M.uid();
      r.plans.forEach(p => { const id = M.uid(); if (r.active === p.id) r.active = id; p.id = id; });
      data.rooms.push(r);
    }
    data.current = clean.rooms[0].id;
  } else {
    const scan = M.fromRoomPlan(json);
    const clean = M.cleanData({ rooms: [{ name: fileName, room: scan.room, plans: [{ name: "스캔 원본", items: scan.items }] }] });
    if (!clean) throw new Error("벽 정보가 없습니다");
    data.rooms.push(clean.rooms[0]);
    data.current = clean.rooms[0].id;
  }
  open(true);
}
$("fileInput").onchange = async function () {
  const file = this.files[0];
  this.value = "";
  if (!file) return;
  try {
    importJSON(JSON.parse(await file.text()), file.name.replace(/\.json$/i, ""));
    $("fileDialog").hidden = true;
    toast("불러왔습니다. 크기와 방향을 확인해 주세요.");
  } catch (e) {
    toast("불러오지 못했습니다: 지원하는 스캔·백업 파일이 아닙니다");
  }
};
$("exportBtn").onclick = async () => {
  const file = new File([JSON.stringify(data)], "room-backup.json", { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

rebuild();
setView("3d");
frame();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
