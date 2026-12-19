/* 화면과 무관한 데이터·기하 계산. 좌표는 바닥 평면 (x, z), 단위 m */
import { CATALOG } from "./furniture.js";

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = (v, lo, hi, fallback) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : fallback);

export function makeItem(type, x = 0, z = 0, rot = 0, extra = {}) {
  const c = CATALOG[type] || CATALOG.box;
  return { id: uid(), type: CATALOG[type] ? type : "box", name: c.name, x, z, rot, w: c.w, d: c.d, h: c.h, y: c.y || 0, color: c.color, ...extra };
}

export function rectRoom(width, depth, height, door = { side: 2, pos: 0.8 }, win = { side: 0, pos: 0.5 }) {
  const a = width / 2, b = depth / 2;
  const walls = [[-a, -b, a, -b], [a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b]]
    .map(([ax, az, bx, bz]) => ({ ax, az, bx, bz, h: height }));
  const openings = [];
  const add = (kind, o, w, h, sill) => {
    if (!o || o.side < 0) return;
    const len = o.side % 2 ? depth : width, ow = Math.min(w, len - 0.1);
    openings.push({ kind, wall: o.side, t: num(o.pos * len, ow / 2, len - ow / 2, len / 2), w: ow, h: Math.min(h, height - sill - 0.05), sill });
  };
  add("door", door, 0.9, 2.05, 0);
  add("window", win, 1.5, 1.2, 0.9);
  return { walls, openings, rect: { width, depth, height, door, win } };
}

export function sampleData() {
  const P = Math.PI;
  const mine = [
    makeItem("bed", -1.0, -0.93, 0), makeItem("desk", 1.25, -0.9, -P / 2), makeItem("monitor", 1.38, -0.9, -P / 2),
    makeItem("chair", 0.62, -0.9, P / 2), makeItem("wardrobe", -1.25, 1.65, P / 2 * 2), makeItem("bookshelf", 1.42, 0.45, -P / 2),
    makeItem("rug", 0.0, 0.3, 0, { w: 1.4, d: 1.0 })
  ];
  const club = [
    makeItem("longtable", 0, 0.1, 0), ...[-0.75, 0, 0.75].flatMap(x => [makeItem("woodchair", x, -0.62, 0), makeItem("woodchair", x, 0.82, P)]),
    makeItem("sofa", -2.55, -0.3, P / 2), makeItem("coffee", -1.75, -0.3, P / 2, { w: 0.9, d: 0.45 }),
    makeItem("locker", 2.77, -1.2, -P / 2), makeItem("fridge", 2.67, -0.3, -P / 2), makeItem("bookshelf", 2.85, 0.6, -P / 2),
    makeItem("whiteboard", 0.4, -1.98, 0), makeItem("plant", -2.7, -1.95, 0)
  ];
  const entry = (name, room, items) => {
    const plan = { id: uid(), name: "기본 배치", items };
    return { id: uid(), name, room, plans: [plan], active: plan.id };
  };
  const rooms = [
    entry("내 방 (예시)", rectRoom(3.2, 4.0, 2.4, { side: 2, pos: 0.25 }, { side: 0, pos: 0.7 }), mine),
    entry("과방 (예시)", rectRoom(6.0, 4.5, 2.6, { side: 2, pos: 0.2 }, { side: 3, pos: 0.5 }), club)
  ];
  return { version: 1, rooms, current: rooms[0].id };
}

/* ---------- 기하 ---------- */
export function corners(it, grow = 0) {
  const c = Math.cos(it.rot), s = Math.sin(it.rot), a = it.w / 2 + grow, b = it.d / 2 + grow;
  return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, z]) => [it.x + x * c + z * s, it.z - x * s + z * c]);
}

/* 벽 끝점을 이어 바닥 다각형을 만든다. 닫히지 않으면 전체를 감싸는 사각형 */
export function floorPolygon(walls) {
  const left = walls.slice(1), path = [[walls[0].ax, walls[0].az], [walls[0].bx, walls[0].bz]];
  while (left.length) {
    const [px, pz] = path[path.length - 1];
    let best = -1, flip = false, dist = 0.35;
    left.forEach((w, i) => {
      const da = Math.hypot(w.ax - px, w.az - pz), db = Math.hypot(w.bx - px, w.bz - pz);
      if (da < dist) { dist = da; best = i; flip = false; }
      if (db < dist) { dist = db; best = i; flip = true; }
    });
    if (best < 0) break;
    const [w] = left.splice(best, 1);
    path.push(flip ? [w.ax, w.az] : [w.bx, w.bz]);
  }
  const first = path[0], last = path[path.length - 1];
  if (!left.length && path.length > 3 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.35) return path.slice(0, -1);
  const xs = walls.flatMap(w => [w.ax, w.bx]), zs = walls.flatMap(w => [w.az, w.bz]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
}

export function inside(poly, x, z) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

/* 벽의 방 안쪽 방향 단위 벡터 */
export function inward(wall, poly) {
  const dx = wall.bx - wall.ax, dz = wall.bz - wall.az, len = Math.hypot(dx, dz) || 1;
  let nx = -dz / len, nz = dx / len;
  const mx = (wall.ax + wall.bx) / 2, mz = (wall.az + wall.bz) / 2;
  if (!inside(poly, mx + nx * 0.05, mz + nz * 0.05)) { nx = -nx; nz = -nz; }
  return [nx, nz];
}

export function overlaps(a, b) {
  const A = corners(a, -0.005), B = corners(b, -0.005);
  for (const P of [A, B]) for (let i = 0; i < 2; i++) {
    const ax = P[i + 1][0] - P[i][0], az = P[i + 1][1] - P[i][1];
    const pa = A.map(p => p[0] * ax + p[1] * az), pb = B.map(p => p[0] * ax + p[1] * az);
    if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
  }
  return true;
}

export const solid = it => !CATALOG[it.type].flat && !CATALOG[it.type].tabletop && it.y < 0.5;

export function problems(it, items, poly) {
  const out = [];
  if (corners(it, -0.015).some(([x, z]) => !inside(poly, x, z))) out.push("벽 밖으로 나감");
  if (solid(it)) {
    const hit = items.filter(o => o.id !== it.id && solid(o) && !(/chair/.test(o.type) && /table|desk/.test(it.type)) &&
      !(/chair/.test(it.type) && /table|desk/.test(o.type)) && overlaps(it, o));
    if (hit.length) out.push(hit.map(o => o.name).join(", ") + "와 겹침");
  }
  return out;
}

/* 올려놓는 물건의 높이: 중심 아래에 있는 가장 높은 가구 윗면 */
export function elevation(it, items) {
  if (!CATALOG[it.type].tabletop) return it.y;
  let top = 0;
  for (const o of items) {
    if (o.id === it.id || !/desk|coffee|longtable|drawer|box/.test(o.type)) continue;
    if (inside(corners(o), it.x, it.z)) top = Math.max(top, o.h);
  }
  return top;
}

function raySegment(px, pz, dx, dz, ax, az, bx, bz) {
  const ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
  if (Math.abs(den) < 1e-9) return Infinity;
  const t = ((ax - px) * ez - (az - pz) * ex) / den, u = ((ax - px) * dz - (az - pz) * dx) / den;
  return t >= -0.005 && u >= -0.001 && u <= 1.001 ? Math.max(0, t) : Infinity;
}

/* 선택한 가구의 네 면에서 가장 가까운 벽·가구까지의 거리 */
export function clearances(it, items, walls) {
  const c = Math.cos(it.rot), s = Math.sin(it.rot);
  const segments = walls.map(w => [w.ax, w.az, w.bx, w.bz]);
  for (const o of items) {
    if (o.id === it.id || !solid(o) || overlaps(it, o)) continue;
    const p = corners(o);
    for (let i = 0; i < 4; i++) segments.push([...p[i], ...p[(i + 1) % 4]]);
  }
  return [[1, 0, it.w, it.d], [-1, 0, it.w, it.d], [0, 1, it.d, it.w], [0, -1, it.d, it.w]].map(([lx, lz, size, side]) => {
    const dx = lx * c + lz * s, dz = -lx * s + lz * c, tx = -dz, tz = dx;
    let best = null;
    for (const k of [0, -0.48, 0.48]) {
      const px = it.x + dx * size / 2 + tx * side * k, pz = it.z + dz * size / 2 + tz * side * k;
      const dist = Math.min(...segments.map(g => raySegment(px, pz, dx, dz, ...g)));
      if (dist < Infinity && (!best || dist < best.dist - 1e-6)) best = { dist, from: [px, pz], to: [px + dx * dist, pz + dz * dist] };
    }
    return best;
  }).filter(Boolean);
}

/* 벽에서 8cm 안쪽이면 딱 붙인다 */
export function snapToWalls(it, walls, poly) {
  for (const w of walls) {
    const [nx, nz] = inward(w, poly), dx = w.bx - w.ax, dz = w.bz - w.az, len2 = dx * dx + dz * dz;
    if (!len2) continue;
    const t = ((it.x - w.ax) * dx + (it.z - w.az) * dz) / len2;
    if (t < 0 || t > 1) continue;
    const near = Math.min(...corners(it).map(([x, z]) => (x - w.ax) * nx + (z - w.az) * nz));
    if (Math.abs(near) < 0.08) { it.x -= nx * near; it.z -= nz * near; }
  }
}

export function wallDistance(walls, x, z) {
  return Math.min(...walls.map(w => {
    const dx = w.bx - w.ax, dz = w.bz - w.az;
    const t = Math.max(0, Math.min(1, ((x - w.ax) * dx + (z - w.az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - w.ax - dx * t, z - w.az - dz * t);
  }));
}

/* ---------- 불러오기 ---------- */
function categoryOf(o) {
  return typeof o.category === "string" ? o.category : Object.keys(o.category || {})[0] || "";
}
function placed(o) {
  const m = Array.isArray(o.transform) ? o.transform.flat() : [];
  const dim = Array.isArray(o.dimensions) ? o.dimensions : [o.dimensions?.x, o.dimensions?.y, o.dimensions?.z];
  if (m.length !== 16 || !m.every(Number.isFinite) || !dim.slice(0, 2).every(Number.isFinite)) return null;
  /* 열 우선 4x4: x축 = m[0..2], 위치 = m[12..14] */
  return { x: m[12], y: m[13], z: m[14], rot: Math.atan2(-m[2], m[0]), w: dim[0], h: dim[1], d: dim[2] || 0 };
}

/* 아이폰 RoomPlan 스캔 JSON (CapturedRoom) */
export function fromRoomPlan(data) {
  const raws = (data.walls || []).map(placed).filter(Boolean);
  if (!raws.length) throw new Error("벽 정보가 없습니다");
  /* 스캔 좌표는 폰을 켠 방향에 따라 비뚤어지므로, 가장 긴 벽이 화면과 나란하도록 돌린다 */
  const longest = raws.reduce((a, b) => (b.w > a.w ? b : a));
  const turn = longest.rot - Math.round(longest.rot / (Math.PI / 2)) * (Math.PI / 2);
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const align = o => o && { ...o, x: o.x * cos - o.z * sin, z: o.x * sin + o.z * cos, rot: o.rot - turn };
  const scanned = raws.map(align);
  const floor = Math.min(...scanned.map(w => w.y - w.h / 2));
  const xs = scanned.map(w => w.x), zs = scanned.map(w => w.z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const walls = scanned.map(w => {
    const hx = Math.cos(w.rot) * w.w / 2, hz = -Math.sin(w.rot) * w.w / 2;
    return { ax: w.x - cx - hx, az: w.z - cz - hz, bx: w.x - cx + hx, bz: w.z - cz + hz, h: num(w.h, 1.8, 5, 2.4) };
  });
  const openings = [];
  for (const [kind, list] of [["door", data.doors], ["window", data.windows], ["door", data.openings]]) {
    for (const raw of list || []) {
      const o = align(placed(raw));
      if (!o) continue;
      const px = o.x - cx, pz = o.z - cz;
      let best = null;
      walls.forEach((w, i) => {
        const dx = w.bx - w.ax, dz = w.bz - w.az, len = Math.hypot(dx, dz);
        const t = ((px - w.ax) * dx + (pz - w.az) * dz) / len, off = Math.abs((px - w.ax) * dz - (pz - w.az) * dx) / len;
        if (t >= 0 && t <= len && off < (best?.off ?? 0.35)) best = { off, wall: i, t };
      });
      if (best) openings.push({ kind, wall: best.wall, t: best.t, w: o.w, h: o.h, sill: Math.max(0, o.y - o.h / 2 - floor) });
    }
  }
  const items = [];
  for (const raw of data.objects || []) {
    const o = align(placed(raw));
    if (!o) continue;
    const cat = categoryOf(raw);
    const size = { w: num(o.w, 0.1, 6, 0.6), h: num(o.h, 0.05, 3, 0.6), d: num(o.d, 0.05, 6, 0.6) };
    const type = cat === "bed" ? "bed" : cat === "sofa" ? "sofa" : cat === "chair" ? "chair" : cat === "refrigerator" ? "fridge"
      : cat === "television" ? "tv" : cat === "storage" ? (size.h > 1.3 ? "wardrobe" : "drawer")
      : cat === "table" ? (size.h < 0.55 ? "coffee" : size.w > 1.7 ? "longtable" : "desk") : "box";
    const bottom = Math.max(0, o.y - o.h / 2 - floor);
    const labels = { stove: "가스레인지", oven: "오븐", sink: "싱크대", washerDryer: "세탁기", toilet: "변기", bathtub: "욕조", dishwasher: "식기세척기", stairs: "계단", fireplace: "벽난로" };
    const item = makeItem(type, o.x - cx, o.z - cz, o.rot, { ...size, y: type === "tv" || bottom > 0.3 ? bottom : 0 });
    if (type === "box") item.name = labels[cat] || "물건";
    items.push(item);
  }
  return { room: { walls, openings }, items };
}

/* 저장 파일 검증 (잘못된 값은 버리거나 보정) */
export function cleanData(data) {
  const rooms = (data?.rooms || []).map(r => {
    const walls = (r.room?.walls || []).filter(w => [w.ax, w.az, w.bx, w.bz].every(Number.isFinite))
      .map(w => ({ ax: w.ax, az: w.az, bx: w.bx, bz: w.bz, h: num(w.h, 1.8, 5, 2.4) }));
    const openings = (r.room?.openings || []).filter(o => walls[o.wall] && [o.t, o.w, o.h, o.sill].every(Number.isFinite));
    const plans = (r.plans || []).map(p => ({
      id: String(p.id || uid()), name: String(p.name || "배치안"),
      items: (p.items || []).filter(i => CATALOG[i.type] && [i.x, i.z, i.rot].every(Number.isFinite)).map(i => ({
        ...makeItem(i.type), id: String(i.id || uid()), name: String(i.name || CATALOG[i.type].name), x: i.x, z: i.z, rot: i.rot,
        w: num(i.w, 0.05, 6, 0.5), d: num(i.d, 0.02, 6, 0.5), h: num(i.h, 0.01, 3.5, 0.5), y: num(i.y, 0, 4, 0),
        color: /^#[0-9a-f]{6}$/i.test(i.color) ? i.color : CATALOG[i.type].color
      }))
    }));
    if (!walls.length || !plans.length) return null;
    const active = plans.some(p => p.id === r.active) ? r.active : plans[0].id;
    return { id: String(r.id || uid()), name: String(r.name || "방"), room: { walls, openings, rect: r.room.rect }, plans, active };
  }).filter(Boolean);
  if (!rooms.length) return null;
  return { version: 1, rooms, current: rooms.some(r => r.id === data.current) ? data.current : rooms[0].id };
}
