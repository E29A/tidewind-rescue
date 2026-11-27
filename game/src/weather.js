// Tidewind Rescue — weather.js
// Dawn sky, drifting clouds, gulls, gusts and storm rain. The weather is
// part of the game: gusts push the plane, and the storm mission flies in
// rain with stronger gusts and a darker sky.
import * as THREE from "three";
import { FLIGHT } from "./config.js";
import { mulberry32 } from "./random.js";

export function buildSky(scene, weather) {
  const group = new THREE.Group();
  group.name = "sky";
  const isStorm = weather === "storm";

  // Sun: low dawn disc + warm directional light.
  const sun = new THREE.DirectionalLight(isStorm ? 0xcfd8e6 : 0xffb36b, isStorm ? 1.1 : 2.4);
  sun.position.set(-420, 260, -320);
  scene.add(sun);
  const hemi = new THREE.HemisphereLight(isStorm ? 0x5a6b7d : 0xffd9a8, 0x2e4a5a, isStorm ? 0.7 : 1.0);
  scene.add(hemi);
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(46, 24),
    new THREE.MeshBasicMaterial({ color: isStorm ? 0xdde3ea : 0xffc06a, fog: false })
  );
  sunDisc.position.set(-1400, 420, -1600);
  sunDisc.lookAt(0, 60, 0);
  group.add(sunDisc);

  // Clouds: flattened pale blobs, unlit so they read bright at dawn.
  const cloudMat = new THREE.MeshBasicMaterial({ color: isStorm ? 0x9aa7b5 : 0xffe9c4, transparent: true, opacity: 0.85, fog: false });
  const rand = mulberry32(55);
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < puffs; j++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(16 + rand() * 22, 8, 6), cloudMat);
      p.position.set((j - puffs / 2) * 26 + rand() * 10, rand() * 6, rand() * 14 - 7);
      p.scale.y = 0.45;
      cloud.add(p);
    }
    cloud.position.set((rand() - 0.5) * 2600, 190 + rand() * 150, (rand() - 0.5) * 2600);
    cloud.userData.drift = 1.5 + rand() * 2.5;
    group.add(cloud);
    clouds.push(cloud);
  }

  // Gulls: tiny white V shapes circling the coast.
  const gullMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const gulls = [];
  for (let i = 0; i < 9; i++) {
    const gull = new THREE.Group();
    const w1 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.7), gullMat);
    w1.rotation.z = 0.5; w1.position.x = -1.2;
    const w2 = w1.clone(); w2.rotation.z = -0.5; w2.position.x = 1.2;
    gull.add(w1, w2);
    const a = (i / 9) * Math.PI * 2;
    gull.userData = { cx: 300 + Math.cos(a) * 260, cz: 300 + Math.sin(a) * 260, r: 90 + i * 12, h: 70 + i * 6, a, speed: 0.12 + (i % 3) * 0.03 };
    group.add(gull);
    gulls.push(gull);
  }

  // Storm rain: a points cloud that falls around the camera.
  let rain = null;
  if (isStorm) {
    const count = FLIGHT.rainDrops;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 320;
      pos[i * 3 + 1] = Math.random() * 160;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 320;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xaec6d8, size: 1.6, transparent: true, opacity: 0.7 }));
    rain.name = "rain";
    group.add(rain);
  }

  scene.add(group);
  return { group, clouds, gulls, rain, sun };
}

// Gusts: slow-changing pseudo-random wind, stronger in storms.
export function gustWind(weather, time, out) {
  const strength = FLIGHT.gustStrength[weather] || 1.2;
  const a = time * 0.11;
  out.x = (Math.sin(a) + Math.sin(a * 2.7) * 0.5) * strength;
  out.z = (Math.cos(a * 0.8) + Math.sin(a * 1.9) * 0.5) * strength;
  return out;
}

export function updateWeather(w, dt, time, camPos) {
  for (const c of w.clouds) {
    c.position.x += c.userData.drift * dt;
    if (c.position.x > 1500) c.position.x = -1500;
  }
  for (const g of w.gulls) {
    const u = g.userData;
    u.a += u.speed * dt;
    g.position.set(u.cx + Math.cos(u.a) * u.r, u.h + Math.sin(time * 0.8 + u.r) * 3, u.cz + Math.sin(u.a) * u.r);
    g.rotation.y = -u.a;
    g.rotation.z = Math.sin(time * 2 + u.r) * 0.15;
  }
  if (w.rain) {
    w.rain.position.set(camPos.x, camPos.y - 60, camPos.z);
    const pos = w.rain.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - dt * 90;
      if (y < 0) y = 160;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }
}
