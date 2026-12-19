import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/* 크기 단위: m. 로컬 좌표는 폭=x, 깊이=z, 앞쪽=+z, 바닥=y 0 */
export const CATALOG = {
  bed:       { name: "침대",       w: 1.10, d: 2.05, h: 0.95, color: "#8fa8c9" },
  desk:      { name: "책상",       w: 1.20, d: 0.60, h: 0.74, color: "#c49a6c" },
  chair:     { name: "사무 의자",  w: 0.60, d: 0.60, h: 0.95, color: "#3d4450" },
  woodchair: { name: "나무 의자",  w: 0.45, d: 0.48, h: 0.85, color: "#a8794f" },
  sofa:      { name: "소파",       w: 1.80, d: 0.85, h: 0.80, color: "#7d8b76" },
  coffee:    { name: "낮은 탁자",  w: 1.00, d: 0.55, h: 0.40, color: "#b98a5e" },
  longtable: { name: "긴 테이블",  w: 2.40, d: 0.90, h: 0.74, color: "#c9a57a" },
  bookshelf: { name: "책장",       w: 0.80, d: 0.30, h: 1.80, color: "#d9c3a0" },
  wardrobe:  { name: "옷장",       w: 1.00, d: 0.60, h: 2.00, color: "#e8e2d6" },
  drawer:    { name: "서랍장",     w: 0.80, d: 0.45, h: 0.90, color: "#b8956f" },
  locker:    { name: "사물함",     w: 0.90, d: 0.45, h: 1.80, color: "#8d9aa8" },
  fridge:    { name: "냉장고",     w: 0.60, d: 0.65, h: 1.70, color: "#d7dce0" },
  tvstand:   { name: "TV 장식장",  w: 1.40, d: 0.40, h: 1.20, color: "#6b5646" },
  tv:        { name: "벽걸이 TV",  w: 1.20, d: 0.08, h: 0.70, color: "#15171b", y: 1.0 },
  monitor:   { name: "모니터",     w: 0.60, d: 0.20, h: 0.45, color: "#1d2026", tabletop: true },
  whiteboard:{ name: "화이트보드", w: 1.50, d: 0.50, h: 1.70, color: "#9aa4ae" },
  floorlamp: { name: "스탠드 조명",w: 0.40, d: 0.40, h: 1.55, color: "#e9d9ae" },
  plant:     { name: "화분",       w: 0.45, d: 0.45, h: 1.10, color: "#4f8a52" },
  mirror:    { name: "전신 거울",  w: 0.55, d: 0.40, h: 1.60, color: "#b08c62" },
  rug:       { name: "러그",       w: 1.60, d: 1.20, h: 0.015, color: "#c98f82", flat: true },
  box:       { name: "상자(직접)", w: 0.60, d: 0.60, h: 0.60, color: "#b7b2a8" }
};

const matCache = new Map();
function mat(color, rough = 0.75, metal = 0, extra = {}) {
  const key = [color, rough, metal, JSON.stringify(extra)].join("|");
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }));
  return matCache.get(key);
}
function shade(color, k) {
  const c = new THREE.Color(color);
  c.offsetHSL(0, 0, k);
  return "#" + c.getHexString();
}
function mesh(g, geometry, material, x, y, z) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}
function box(g, w, h, d, material, x, y, z, r = 0.012) {
  const radius = Math.max(0.001, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
  return mesh(g, new RoundedBoxGeometry(w, h, d, 3, radius), material, x, y, z);
}
function cyl(g, rt, rb, h, material, x, y, z, seg = 24) {
  return mesh(g, new THREE.CylinderGeometry(rt, rb, h, seg), material, x, y, z);
}
function legs(g, w, d, h, r, material, inset = 0.05) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cyl(g, r, r * 0.7, h, material, sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset));
}

const BUILD = {
  bed(g, w, d, h, color) {
    const wood = mat("#8a6a4c", 0.6), sheet = mat("#f3f0ea", 0.95);
    const base = Math.min(0.28, h * 0.32), top = base + 0.2;
    legs(g, w, d, 0.1, 0.035, wood);
    box(g, w, base - 0.1, d, wood, 0, 0.1 + (base - 0.1) / 2, 0);
    box(g, w, h - 0.1, 0.07, wood, 0, 0.1 + (h - 0.1) / 2, -d / 2 + 0.035, 0.03);
    box(g, w * 0.96, 0.2, d - 0.1, sheet, 0, base + 0.1, 0.03, 0.06);
    box(g, w * 0.99, 0.09, d * 0.66, mat(color, 0.95), 0, top + 0.02, d / 2 - d * 0.33 - 0.01, 0.04);
    box(g, w * 0.99, 0.03, 0.14, mat(shade(color, 0.14), 0.95), 0, top + 0.075, d / 2 - d * 0.66 + 0.06, 0.012);
    const n = w > 1.3 ? 2 : 1;
    for (let i = 0; i < n; i++)
      box(g, Math.min(0.6, w / n - 0.14), 0.13, 0.34, sheet, n === 1 ? 0 : (i ? w / 4 : -w / 4), top + 0.05, -d / 2 + 0.32, 0.065);
  },
  desk(g, w, d, h, color) {
    const wood = mat(color, 0.5), frame = mat("#3a3d42", 0.4, 0.6);
    box(g, w, 0.035, d, wood, 0, h - 0.0175, 0);
    legs(g, w, d, h - 0.035, 0.022, frame, 0.045);
    if (w >= 0.9) {
      const dw = Math.min(0.4, w * 0.32), x = w / 2 - dw / 2 - 0.08;
      box(g, dw, 0.3, d * 0.85, wood, x, h - 0.19, 0);
      for (const y of [h - 0.115, h - 0.265]) {
        box(g, dw - 0.025, 0.13, 0.012, mat(shade(color, 0.07), 0.5), x, y, d * 0.425 + 0.006);
        box(g, dw * 0.35, 0.012, 0.018, frame, x, y + 0.025, d * 0.425 + 0.018);
      }
    }
  },
  chair(g, w, d, h, color) {
    const metal = mat("#22252a", 0.35, 0.7), cloth = mat(color, 0.95), seat = h * 0.49;
    const r = Math.min(w, d) * 0.46;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const arm = box(g, 0.04, 0.035, r, metal, Math.sin(a) * r / 2, 0.075, Math.cos(a) * r / 2);
      arm.rotation.y = a;
      const wheel = cyl(g, 0.03, 0.03, 0.035, metal, Math.sin(a) * r * 0.95, 0.03, Math.cos(a) * r * 0.95, 14);
      wheel.rotation.z = Math.PI / 2;
    }
    cyl(g, 0.028, 0.035, seat - 0.11, metal, 0, (seat - 0.11) / 2 + 0.08, 0);
    box(g, w * 0.78, 0.08, d * 0.75, cloth, 0, seat, 0.02, 0.035);
    box(g, w * 0.7, h - seat - 0.14, 0.07, cloth, 0, seat + 0.14 + (h - seat - 0.14) / 2, -d * 0.36, 0.035);
    box(g, 0.05, 0.26, 0.03, metal, 0, seat + 0.09, -d * 0.36);
    for (const s of [-1, 1]) {
      box(g, 0.025, 0.2, 0.025, metal, s * w * 0.43, seat + 0.08, 0);
      box(g, 0.06, 0.03, d * 0.42, metal, s * w * 0.43, seat + 0.19, 0.03);
    }
  },
  woodchair(g, w, d, h, color) {
    const wood = mat(color, 0.55), seat = h * 0.52;
    legs(g, w, d, seat, 0.022, wood, 0.035);
    box(g, w, 0.04, d, wood, 0, seat, 0);
    for (const s of [-1, 1]) box(g, 0.035, h - seat, 0.035, wood, s * (w / 2 - 0.035), seat + (h - seat) / 2, -d / 2 + 0.035);
    box(g, w - 0.04, 0.09, 0.025, wood, 0, h - 0.05, -d / 2 + 0.035);
    box(g, w - 0.08, 0.045, 0.02, wood, 0, seat + (h - seat) * 0.45, -d / 2 + 0.035);
  },
  sofa(g, w, d, h, color) {
    const cloth = mat(color, 1), soft = mat(shade(color, 0.05), 1), wood = mat("#5a4332", 0.6);
    const arm = Math.min(0.18, w * 0.1), inner = w - arm * 2;
    legs(g, w, d, 0.09, 0.03, wood, 0.08);
    box(g, w, 0.22, d, cloth, 0, 0.2, 0, 0.05);
    box(g, inner, h - 0.31, 0.2, cloth, 0, 0.31 + (h - 0.31) / 2, -d / 2 + 0.1, 0.07);
    for (const s of [-1, 1]) box(g, arm, h * 0.48, d, cloth, s * (w / 2 - arm / 2), 0.31 + h * 0.48 / 2 - 0.05, 0, 0.07);
    const n = Math.max(1, Math.round(inner / 0.65)), cw = inner / n;
    for (let i = 0; i < n; i++) {
      const x = -inner / 2 + cw * (i + 0.5);
      box(g, cw - 0.012, 0.15, d - 0.22, soft, x, 0.385, 0.1, 0.055);
      box(g, cw - 0.03, h * 0.42, 0.16, soft, x, 0.46 + h * 0.21, -d / 2 + 0.27, 0.075).rotation.x = -0.12;
    }
  },
  coffee(g, w, d, h, color) {
    const wood = mat(color, 0.45);
    box(g, w, 0.04, d, wood, 0, h - 0.02, 0, 0.018);
    legs(g, w, d, h - 0.04, 0.028, mat(shade(color, -0.18), 0.5), 0.07);
    box(g, w * 0.82, 0.018, d * 0.76, wood, 0, h * 0.32, 0);
  },
  longtable(g, w, d, h, color) {
    const wood = mat(color, 0.45), frame = mat("#34373c", 0.4, 0.6);
    box(g, w, 0.045, d, wood, 0, h - 0.0225, 0);
    for (const sx of [-1, 1]) {
      const x = sx * (w / 2 - 0.18);
      for (const sz of [-1, 1]) box(g, 0.05, h - 0.045, 0.05, frame, x, (h - 0.045) / 2, sz * (d / 2 - 0.1));
      box(g, 0.05, 0.05, d - 0.2, frame, x, h - 0.07, 0);
    }
    box(g, w - 0.36, 0.05, 0.04, frame, 0, h - 0.07, 0);
  },
  bookshelf(g, w, d, h, color) {
    const wood = mat(color, 0.6), t = 0.025;
    for (const s of [-1, 1]) box(g, t, h, d, wood, s * (w / 2 - t / 2), h / 2, 0, 0.004);
    box(g, w, h, 0.012, mat(shade(color, -0.1), 0.7), 0, h / 2, -d / 2 + 0.006, 0.002);
    const rows = Math.max(1, Math.round(h / 0.36)), gap = (h - t) / rows;
    const colors = ["#a5483f", "#3f6a8a", "#d2a447", "#4d7a57", "#7a5a8c", "#d8d2c4", "#2f3b4c"];
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let r = 0; r <= rows; r++) box(g, w - t * 2, t, d, wood, 0, t / 2 + gap * r, 0, 0.004);
    for (let r = 0; r < rows; r++) {
      let x = -w / 2 + t + 0.01;
      const end = x + (w - t * 2 - 0.02) * (0.55 + rand() * 0.4);
      while (x < end) {
        const bw = 0.022 + rand() * 0.028, bh = gap * (0.55 + rand() * 0.3);
        if (x + bw > w / 2 - t) break;
        box(g, bw - 0.002, bh, d * 0.7, mat(colors[Math.floor(rand() * colors.length)], 0.8), x + bw / 2, t + gap * r + bh / 2, 0.01, 0.003);
        x += bw;
      }
    }
  },
  wardrobe(g, w, d, h, color) {
    const body = mat(color, 0.6), metal = mat("#7b7f85", 0.3, 0.9);
    box(g, w, h - 0.06, d - 0.02, body, 0, 0.06 + (h - 0.06) / 2, -0.01);
    box(g, w - 0.06, 0.06, d - 0.08, mat(shade(color, -0.25), 0.7), 0, 0.03, -0.02);
    for (const s of [-1, 1]) {
      box(g, w / 2 - 0.008, h - 0.09, 0.02, mat(shade(color, 0.03), 0.55), s * w / 4, 0.07 + (h - 0.09) / 2, d / 2 - 0.01, 0.006);
      box(g, 0.018, 0.24, 0.025, metal, s * 0.045, h * 0.52, d / 2 + 0.012);
    }
  },
  drawer(g, w, d, h, color) {
    const body = mat(color, 0.6), metal = mat("#d8d3c8", 0.35, 0.7);
    legs(g, w, d, 0.08, 0.025, mat(shade(color, -0.2), 0.6), 0.05);
    box(g, w, h - 0.08, d - 0.02, body, 0, 0.08 + (h - 0.08) / 2, -0.01);
    const n = Math.max(2, Math.round((h - 0.08) / 0.2)), dh = (h - 0.11) / n;
    for (let i = 0; i < n; i++) {
      const y = 0.095 + dh * (i + 0.5);
      box(g, w - 0.04, dh - 0.015, 0.02, mat(shade(color, 0.05), 0.55), 0, y, d / 2 - 0.01, 0.006);
      for (const s of [-1, 1]) mesh(g, new THREE.SphereGeometry(0.016, 14, 10), metal, s * w * 0.2, y, d / 2 + 0.012);
    }
  },
  locker(g, w, d, h, color) {
    const steel = mat(color, 0.45, 0.5), dark = mat("#2d3238", 0.6, 0.4);
    box(g, w, h, d - 0.02, steel, 0, h / 2, -0.01);
    const n = Math.max(1, Math.round(w / 0.3)), lw = w / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + lw * (i + 0.5);
      box(g, lw - 0.012, h - 0.05, 0.015, mat(shade(color, 0.04), 0.4, 0.5), x, h / 2, d / 2 - 0.008, 0.005);
      for (let v = 0; v < 4; v++) box(g, lw * 0.5, 0.01, 0.006, dark, x, h - 0.14 - v * 0.035, d / 2 + 0.002);
      box(g, 0.022, 0.09, 0.022, dark, x + lw * 0.3, h * 0.52, d / 2 + 0.008);
    }
  },
  fridge(g, w, d, h, color) {
    const body = mat(color, 0.28, 0.55), metal = mat("#8c9298", 0.25, 0.9);
    box(g, w, h - 0.03, d - 0.06, body, 0, 0.03 + (h - 0.03) / 2, -0.03, 0.03);
    box(g, w - 0.04, 0.03, d - 0.1, mat("#33373c"), 0, 0.015, -0.04);
    const split = h * 0.64;
    box(g, w - 0.006, split - 0.04, 0.055, body, 0, 0.04 + (split - 0.04) / 2, d / 2 - 0.028, 0.02);
    box(g, w - 0.006, h - split - 0.012, 0.055, body, 0, split + (h - split) / 2 + 0.003, d / 2 - 0.028, 0.02);
    box(g, 0.022, 0.34, 0.03, metal, -w / 2 + 0.06, split - 0.24, d / 2 + 0.012);
    box(g, 0.022, 0.2, 0.03, metal, -w / 2 + 0.06, split + 0.17, d / 2 + 0.012);
  },
  tvstand(g, w, d, h, color) {
    const wood = mat(color, 0.55), black = mat("#111317", 0.3, 0.4), low = Math.min(0.45, h * 0.4);
    legs(g, w, d, 0.1, 0.025, black, 0.08);
    box(g, w, low - 0.1, d, wood, 0, 0.1 + (low - 0.1) / 2, 0);
    for (const s of [-1, 0, 1]) box(g, w / 3 - 0.02, low - 0.14, 0.012, mat(shade(color, 0.05), 0.5), s * w / 3, 0.1 + (low - 0.1) / 2, d / 2 + 0.004);
    box(g, 0.28, 0.012, 0.2, black, 0, low + 0.006, 0);
    box(g, 0.05, 0.09, 0.025, black, 0, low + 0.05, -0.02);
    const sh = h - low - 0.08;
    box(g, w * 0.85, sh, 0.035, black, 0, low + 0.08 + sh / 2, -0.01, 0.008);
    box(g, w * 0.85 - 0.025, sh - 0.025, 0.004, mat("#1b2b44", 0.12, 0.6), 0, low + 0.08 + sh / 2, 0.01, 0.001);
  },
  tv(g, w, d, h, color) {
    box(g, w, h, d * 0.7, mat(color, 0.3, 0.4), 0, h / 2, -d * 0.1, 0.008);
    box(g, w - 0.025, h - 0.025, 0.004, mat("#1b2b44", 0.12, 0.6), 0, h / 2, d * 0.27, 0.001);
  },
  monitor(g, w, d, h, color) {
    const body = mat(color, 0.35, 0.5);
    box(g, w * 0.34, 0.012, d, body, 0, 0.006, 0);
    box(g, 0.035, h * 0.35, 0.025, body, 0, h * 0.18, -0.02);
    box(g, w, h * 0.72, 0.028, body, 0, h * 0.64, 0, 0.008);
    box(g, w - 0.022, h * 0.72 - 0.022, 0.004, mat("#24466e", 0.15, 0.4, { emissive: "#10233d" }), 0, h * 0.64, 0.015, 0.001);
  },
  whiteboard(g, w, d, h, color) {
    const metal = mat(color, 0.35, 0.8), boardH = Math.min(0.95, h * 0.58);
    box(g, w, boardH, 0.035, metal, 0, h - boardH / 2, 0, 0.008);
    box(g, w - 0.05, boardH - 0.05, 0.006, mat("#fbfcfd", 0.15), 0, h - boardH / 2, 0.019, 0.002);
    box(g, w * 0.7, 0.018, 0.07, metal, 0, h - boardH - 0.005, 0.04);
    ["#d93b4f", "#2b6fd6", "#222222"].forEach((c, i) =>
      cyl(g, 0.009, 0.009, 0.12, mat(c, 0.4), -0.16 + i * 0.16, h - boardH + 0.012, 0.05, 10).rotation.z = Math.PI / 2);
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 0.02);
      cyl(g, 0.018, 0.018, h - 0.08, metal, x, (h - 0.08) / 2 + 0.06, -0.025);
      box(g, 0.04, 0.035, d, metal, x, 0.065, 0);
      for (const z of [-1, 1]) mesh(g, new THREE.SphereGeometry(0.03, 14, 10), mat("#22252a"), x, 0.03, z * (d / 2 - 0.03));
    }
  },
  floorlamp(g, w, d, h, color) {
    const metal = mat("#2f3238", 0.3, 0.8);
    cyl(g, w * 0.35, w * 0.38, 0.03, metal, 0, 0.015, 0);
    cyl(g, 0.012, 0.012, h - 0.3, metal, 0, (h - 0.3) / 2, 0);
    const lampShade = mesh(g, new THREE.CylinderGeometry(w * 0.3, w * 0.5, 0.3, 32, 1, true),
      mat(color, 0.9, 0, { emissive: "#7a5c25", side: THREE.DoubleSide }), 0, h - 0.15, 0);
    lampShade.castShadow = false;
    const light = new THREE.PointLight("#ffd28a", 0.9, 3.5, 1.6);
    light.position.set(0, h - 0.17, 0);
    g.add(light);
  },
  plant(g, w, d, h, color) {
    const r = Math.min(w, d) / 2, potH = h * 0.28;
    cyl(g, r * 0.68, r * 0.5, potH, mat("#c7795a", 0.85), 0, potH / 2, 0);
    cyl(g, r * 0.63, r * 0.63, 0.015, mat("#3c2d21", 1), 0, potH, 0);
    cyl(g, 0.012, 0.018, h * 0.45, mat("#6b5134", 0.9), 0, potH + h * 0.22, 0, 8);
    const leaf = new THREE.SphereGeometry(1, 10, 7);
    for (let i = 0; i < 34; i++) {
      const a = i * 2.399, t = i / 34, spread = r * (0.25 + 0.7 * Math.sin(t * Math.PI));
      const m = mesh(g, leaf.clone(), mat(shade(color, ((i % 5) - 2) * 0.035), 0.8),
        Math.cos(a) * spread * 0.75, potH + h * 0.16 + t * h * 0.5, Math.sin(a) * spread * 0.75);
      m.scale.set(r * 0.3, 0.018, r * 0.15);
      m.rotation.set(Math.sin(a) * 0.5, -a, 0.45);
    }
    leaf.dispose();
  },
  mirror(g, w, d, h, color) {
    const wood = mat(color, 0.55);
    box(g, w, h - 0.08, 0.04, wood, 0, 0.08 + (h - 0.08) / 2, 0, 0.012);
    box(g, w - 0.07, h - 0.15, 0.006, mat("#cfe0ea", 0.04, 0.95), 0, 0.08 + (h - 0.08) / 2, 0.022, 0.002);
    for (const s of [-1, 1]) box(g, 0.035, 0.08, d, wood, s * (w / 2 - 0.04), 0.04, 0);
  },
  rug(g, w, d, h, color) {
    box(g, w, 0.012, d, mat(color, 1), 0, 0.006, 0, 0.005);
    box(g, w * 0.86, 0.003, d * 0.82, mat(shade(color, 0.12), 1), 0, 0.0135, 0, 0.001);
    box(g, w * 0.74, 0.003, d * 0.68, mat(color, 1), 0, 0.0155, 0, 0.001);
  }
};
BUILD.box = (g, w, d, h, color) => box(g, w, h, d, mat(color, 0.7), 0, h / 2, 0, 0.02);

export function buildFurniture(item) {
  const group = new THREE.Group();
  (BUILD[item.type] || BUILD.box)(group, item.w, item.d, item.h, item.color);
  group.userData.itemId = item.id;
  return group;
}
export function disposeGroup(group) {
  group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
}
