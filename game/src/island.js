// Tidewind Rescue — island.js
// The archipelago: a heightfield island with a town, a lighthouse islet and
// a beach islet, plus the runways, pads, houses and trees that sit on it.
// heightAt(x, z) is the single source of truth — the flight model, the
// rings and the camera all ask it, so the ground you see is the ground
// you can hit.
import * as THREE from "three";
import { WORLD } from "./config.js";
import { clamp, lerp, makeNoise } from "./random.js";

const noiseA = makeNoise(101);
const noiseB = makeNoise(202);

// Flat pads carved into the terrain so runways are actually landable.
const PADS = [
  { kind: "rect", x: WORLD.runway.x, z: WORLD.runway.z, h: WORLD.runway.heading, len: 460, wid: 90, y: 12 },
  { kind: "rect", x: WORLD.beachStrip.x, z: WORLD.beachStrip.z, h: WORLD.beachStrip.heading, len: 380, wid: 70, y: 3 },
  { kind: "rect", x: WORLD.lighthouseStrip.x, z: WORLD.lighthouseStrip.z, h: WORLD.lighthouseStrip.heading, len: 340, wid: 60, y: 18 },
  { kind: "circle", x: WORLD.hospitalPad.x, z: WORLD.hospitalPad.z, r: 60, y: 24 },
  { kind: "circle", x: WORLD.townCenter.x, z: WORLD.townCenter.z, r: 190, y: 20 },
  // Approach corridor west of the main runway: a cleared valley so the
  // glide slope reaches the threshold instead of the hills short of it.
  { kind: "rect", x: WORLD.runway.x - 400, z: WORLD.runway.z, h: WORLD.runway.heading, len: 460, wid: 140, y: 13 },
];

function padBlend(x, z) {
  let best = 0, bestY = 0;
  for (const p of PADS) {
    let d = 1e9;
    if (p.kind === "circle") {
      d = Math.hypot(x - p.x, z - p.z) / p.r;
    } else {
      // Heading convention (same as the flight model): heading 0 faces -Z,
      // heading 90 faces +X. Along = (sin a, -cos a), across = (cos a, sin a).
      const a = (p.h * Math.PI) / 180;
      const dx = x - p.x, dz = z - p.z;
      const along = Math.abs(dx * Math.sin(a) - dz * Math.cos(a)) / (p.len / 2);
      const across = Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) / (p.wid / 2);
      d = Math.max(along, across);
    }
    const w = clamp(1 - (d - 0.55) / 0.45, 0, 1);
    if (w > best) { best = w; bestY = p.y; }
  }
  return { w: best, y: bestY };
}

function islandMask(x, z) {
  const dMain = Math.hypot(x, z) / WORLD.islandRadius;
  const dBeach = Math.hypot(x - 620, z - 640) / 250;
  const dLight = Math.hypot(x + 720, z + 620) / 230;
  const m = Math.min(dMain, dBeach, dLight);
  return clamp(1 - (m - 0.72) / 0.28, 0, 1);
}

export function heightAt(x, z) {
  const mask = islandMask(x, z);
  if (mask <= 0) return -6; // sea floor, well below the water plane
  let h = 4 + noiseA(x * 0.004, z * 0.004) * 26 + noiseB(x * 0.013, z * 0.013) * 9;
  // Cliff ridge for the canyon slalom: a raised spine north-east of town.
  const ridge = Math.exp(-Math.pow((z + 420 + (x - 430) * 0.12) / 90, 2));
  h += ridge * 55 * clamp(1 - Math.abs(x - 430) / 700, 0, 1);
  // Mountain peak at the island's north end.
  const peak = Math.exp(-(Math.pow(x - 120, 2) + Math.pow(z + 700, 2)) / (2 * 260 * 260));
  h += peak * 120;
  h = 2 + h * mask;
  const pad = padBlend(x, z);
  return lerp(h, pad.y, pad.w);
}

export function groundHeight(x, z) {
  return Math.max(heightAt(x, z), 0);
}

function terrainColor(h, x, z) {
  const c = new THREE.Color();
  if (h < 2.5) c.setHex(0xe8d49a);            // sand
  else if (h < 26) c.setHex(0x7fae5a);        // meadow
  else if (h < 60) c.setHex(0x4d7a3d);        // forest floor
  else if (h < 110) c.setHex(0x8a7f74);       // rock
  else c.setHex(0xd8d3c8);                    // high ridge
  // Patchwork fields near the town.
  const fx = Math.floor(x / 90) + Math.floor(z / 90);
  if (h > 4 && h < 26 && (fx % 3 === 0)) c.multiplyScalar(0.82);
  return c;
}

export function buildIsland(scene) {
  const group = new THREE.Group();
  group.name = "island";

  // --- Terrain mesh (vertex-coloured heightfield) ---
  const SIZE = 2600, SEG = 180;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const c = terrainColor(h, x, z);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ vertexColors: true })
  );
  terrain.name = "terrain";
  group.add(terrain);

  // --- Sea ---
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(5200, 5200),
    new THREE.MeshPhongMaterial({ color: 0x1d6f8e, shininess: 120, specular: 0x88bbcc })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0;
  sea.name = "sea";
  group.add(sea);

  // --- Runways, strips and pads ---
  buildRunway(group, WORLD.runway, 0x2e3138);
  buildRunway(group, WORLD.beachStrip, 0xcbb98a);
  buildRunway(group, WORLD.lighthouseStrip, 0x3a3f4a);
  buildHelipad(group);

  // --- Town: houses with lit windows around the centre ---
  const houseGeo = new THREE.BoxGeometry(14, 9, 12);
  const roofGeo = new THREE.ConeGeometry(10, 5, 4);
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xf3e6c8 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xb4502e });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < 42; i++) {
    const a = rand() * Math.PI * 2, r = 40 + rand() * 150;
    const x = WORLD.townCenter.x + Math.cos(a) * r;
    const z = WORLD.townCenter.z + Math.sin(a) * r * 0.8;
    const y = heightAt(x, z);
    if (y < 6) continue;
    const house = new THREE.Mesh(houseGeo, wallMat);
    house.position.set(x, y + 4.5, z);
    house.rotation.y = rand() * Math.PI;
    house.scale.setScalar(0.7 + rand() * 0.7);
    group.add(house);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(x, y + 11 * house.scale.y, z);
    roof.rotation.y = Math.PI / 4 + house.rotation.y;
    roof.scale.copy(house.scale);
    group.add(roof);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.4), winMat);
    win.position.set(x, y + 5, z + 6.1 * house.scale.z);
    win.rotation.y = house.rotation.y;
    group.add(win);
  }

  // --- Lighthouse (white/red bands + rotating beam group) ---
  const lh = new THREE.Group();
  lh.position.set(WORLD.lighthouse.x, heightAt(WORLD.lighthouse.x, WORLD.lighthouse.z), WORLD.lighthouse.z);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 7, 42, 12),
    new THREE.MeshLambertMaterial({ color: 0xf5f2e8 })
  );
  tower.position.y = 21;
  lh.add(tower);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 6.2, 8, 12),
    new THREE.MeshLambertMaterial({ color: 0xc23b2e })
  );
  band.position.y = 26;
  lh.add(band);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff2b0 })
  );
  lamp.position.y = 44;
  lh.add(lamp);
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(7, 90, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.rotation.z = Math.PI / 2;
  beam.position.set(45, 44, 0);
  const beamGroup = new THREE.Group();
  beamGroup.position.y = 0;
  beamGroup.add(beam);
  beamGroup.name = "lighthouseBeam";
  lh.add(beamGroup);
  group.add(lh);

  // --- Trees (instanced cones + trunks) and rocks ---
  const treeGeo = new THREE.ConeGeometry(4.5, 13, 6);
  const treeMat = new THREE.MeshLambertMaterial({ color: 0x2f6b2a });
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, 320);
  const dummy = new THREE.Object3D();
  let placed = 0, guard = 0;
  while (placed < 320 && guard++ < 4000) {
    const x = (rand() - 0.5) * 1900, z = (rand() - 0.5) * 1900;
    const h = heightAt(x, z);
    if (h < 6 || h > 55) continue;
    if (padBlend(x, z).w > 0.2) continue;
    dummy.position.set(x, h + 6, z);
    dummy.scale.setScalar(0.7 + rand() * 1.1);
    dummy.rotation.y = rand() * Math.PI;
    dummy.updateMatrix();
    trees.setMatrixAt(placed++, dummy.matrix);
  }
  trees.count = placed;
  group.add(trees);

  const rockGeo = new THREE.DodecahedronGeometry(6, 0);
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x8d8578 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 90);
  placed = 0; guard = 0;
  while (placed < 90 && guard++ < 2000) {
    const x = (rand() - 0.5) * 2000, z = (rand() - 0.5) * 2000;
    const h = heightAt(x, z);
    if (h < 2 || h > 120) continue;
    dummy.position.set(x, h + 2, z);
    dummy.scale.set(0.5 + rand(), 0.4 + rand() * 0.8, 0.5 + rand());
    dummy.rotation.set(rand() * 3, rand() * 3, 0);
    dummy.updateMatrix();
    rocks.setMatrixAt(placed++, dummy.matrix);
  }
  rocks.count = placed;
  group.add(rocks);

  // --- Windsock at the main runway ---
  const sock = new THREE.Group();
  sock.position.set(WORLD.runway.x + 40, heightAt(WORLD.runway.x + 40, WORLD.runway.z + 30), WORLD.runway.z + 30);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 9, 6), new THREE.MeshLambertMaterial({ color: 0xdddddd }));
  pole.position.y = 4.5;
  sock.add(pole);
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(1.6, 6, 8),
    new THREE.MeshLambertMaterial({ color: 0xff7a1a })
  );
  cone.rotation.z = -Math.PI / 2;
  cone.position.set(3, 8.6, 0);
  cone.name = "windsockCone";
  sock.add(cone);
  group.add(sock);

  scene.add(group);
  return { group, beamGroup, windsockCone: cone };
}

function buildRunway(group, strip, colorHex) {
  // A group rotated so local +X runs along the strip (heading convention:
  // heading 0 faces -Z, 90 faces +X, so rotation.y = 90deg - heading).
  const a = (strip.heading * Math.PI) / 180;
  const holder = new THREE.Group();
  holder.position.set(strip.x, heightAt(strip.x, strip.z) + 0.25, strip.z);
  holder.rotation.y = Math.PI / 2 - a;
  holder.name = "runway";
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(strip.length, strip.width),
    new THREE.MeshLambertMaterial({ color: colorHex })
  );
  pad.rotation.x = -Math.PI / 2;
  holder.add(pad);
  // Centreline dashes (local coords: X along, Z across).
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const n = Math.floor(strip.length / 28);
  for (let i = 0; i < n; i++) {
    const t = (i - (n - 1) / 2) * 28;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.6), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(t, 0.06, 0);
    holder.add(dash);
  }
  // Edge lights.
  const lightGeo = new THREE.SphereGeometry(0.9, 6, 5);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0x7dff9a });
  for (let s = -1; s <= 1; s += 2) {
    for (let i = 0; i <= 8; i++) {
      const t = (i / 8 - 0.5) * strip.length;
      const lamp = new THREE.Mesh(lightGeo, lightMat);
      lamp.position.set(t, 0.8, s * (strip.width / 2 - 2));
      holder.add(lamp);
    }
  }
  group.add(holder);
}

function buildHelipad(group) {
  const p = WORLD.hospitalPad;
  const y = heightAt(p.x, p.z) + 0.3;
  const pad = new THREE.Mesh(
    new THREE.CircleGeometry(p.radius, 24),
    new THREE.MeshLambertMaterial({ color: 0x374151 })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(p.x, y, p.z);
  pad.name = "helipad";
  group.add(pad);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(p.radius - 2, p.radius, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(p.x, y + 0.05, p.z);
  group.add(ring);
  const hBar = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 16),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  hBar.rotation.x = -Math.PI / 2;
  hBar.position.set(p.x, y + 0.06, p.z);
  group.add(hBar);
}
