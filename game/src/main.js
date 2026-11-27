// Tidewind Rescue — main.js
// Bootstrap + game loop + menus. Builds the scene (island, sky, aircraft,
// rings), runs the menu / fly / pause / done state machine, and keeps the
// HUD, audio and camera in step. Nothing here is copied from any other
// entry: the flight model, the missions and the island are this game's own.
import * as THREE from "three";
import { GAME_NAME, WORLD, AIRCRAFT, AIRCRAFT_ORDER, MISSIONS, MISSION_ORDER, FLIGHT, aircraftById, missionById } from "./config.js";
import { buildIsland, heightAt, groundHeight } from "./island.js";
import { buildAircraft, buildCockpitPanel, animateAircraft } from "./aircraft.js";
import { createFlightState, stepFlight } from "./physics.js";
import { createMission, updateMission, landingTarget } from "./missions.js";
import { buildSky, gustWind, updateWeather } from "./weather.js";
import { createCameraRig, updateCamera, cycleCamera } from "./camera.js";
import { buildHud, updateHud, showBanner } from "./hud.js";
import { createAudio } from "./audio.js";
import { createInput } from "./input.js";
import { applyShot } from "./shots.js";

const params = new URLSearchParams(window.location.search);
const SHOT = params.get("shot");
const SEED = parseInt(params.get("seed") || "1", 10);

window.addEventListener("error", (e) => {
  const box = document.getElementById("error-box");
  if (box) box.textContent = "ERROR: " + e.message;
});

// ---------- Renderer / scene ----------
const canvas = document.getElementById("game-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf7b06a);
scene.fog = new THREE.Fog(0xf2a56b, 900, 3400);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 6000);
const rig = createCameraRig(camera);

// ---------- Game state ----------
const game = {
  state: "menu", // menu | fly | paused | done | crashed | shot
  aircraftId: "kestrel",
  missionId: "ringrun",
  spec: aircraftById("kestrel"),
  flight: null,
  mission: null,
  plane: null,
  panel: null,
  ringsGroup: null,
  beacon: null,
  weather: null,
  island: null,
  audio: null,
  hud: null,
  input: null,
  time: 0,
  best: loadBest(),
  wind: { x: 0, z: 0 },
  lastWarnBeep: 0,
};

function loadBest() {
  try { return JSON.parse(localStorage.getItem("tidewind-best") || "{}"); }
  catch { return {}; }
}
function saveBest() {
  try { localStorage.setItem("tidewind-best", JSON.stringify(game.best)); } catch { /* offline-safe */ }
}

// ---------- World building ----------
function buildWorld() {
  game.island = buildIsland(scene);
  game.weather = buildSky(scene, missionById(game.missionId).weather);
  game.ringsGroup = new THREE.Group();
  game.ringsGroup.name = "rings";
  scene.add(game.ringsGroup);
  // Landing beacon: a pulsing gold ring on the target pad.
  const beacon = new THREE.Mesh(
    new THREE.RingGeometry(14, 18, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
  );
  beacon.rotation.x = -Math.PI / 2;
  beacon.name = "landingBeacon";
  scene.add(beacon);
  game.beacon = beacon;
}

function buildPlane() {
  if (game.plane) scene.remove(game.plane);
  if (game.panel) scene.remove(game.panel);
  game.plane = buildAircraft(game.aircraftId);
  scene.add(game.plane);
  game.panel = buildCockpitPanel(game.spec);
  game.panel.scale.setScalar(0.6);
  game.panel.position.set(0, 0, 0);
  scene.add(game.panel);
}

function buildRings() {
  while (game.ringsGroup.children.length) {
    const c = game.ringsGroup.children.pop();
    c.geometry?.dispose();
  }
  const rings = game.mission.rings;
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(FLIGHT.ringRadius, 1.7, 10, 36),
      new THREE.MeshStandardMaterial({ color: 0xff8c2e, emissive: 0x903a00, emissiveIntensity: 0.7, metalness: 0.2, roughness: 0.4 })
    );
    torus.position.set(r.x, r.y, r.z);
    // Face the ring along the course: toward the next ring (or the runway).
    const nxt = rings[i + 1] || { x: WORLD.runway.x, y: 40, z: WORLD.runway.z };
    torus.lookAt(nxt.x, nxt.y, nxt.z);
    torus.userData.index = i;
    game.ringsGroup.add(torus);
  }
}

function spawnFlight() {
  const r = WORLD.runway;
  const spawn = { x: r.x, y: groundHeight(r.x, r.z) + 0.4, z: r.z, heading: r.heading };
  game.flight = createFlightState(game.spec, spawn);
  game.mission = createMission(game.missionId, SEED);
  game.landingWps = null;
  game.landingWp = 0;
  buildRings();
  updateBeacon();
  rig.mode = "chase";
  rig.snapNext = true;
}

function updateBeacon() {
  const tgt = landingTarget(game.missionId, game.mission ? game.mission.phase : "fly");
  const y = tgt.radius ? heightAt(tgt.x, tgt.z) + 1 : heightAt(tgt.x, tgt.z) + 1;
  game.beacon.position.set(tgt.x, y, tgt.z);
}

// ---------- Menus ----------
function buildMenuCards() {
  const acBox = document.getElementById("aircraft-cards");
  for (const id of AIRCRAFT_ORDER) {
    const a = AIRCRAFT[id];
    const card = document.createElement("button");
    card.className = "card" + (id === game.aircraftId ? " sel" : "");
    card.dataset.id = id;
    card.innerHTML = `<b>${a.name}</b><small>${a.blurb}</small>
      <span class="best">SPD ${a.maxSpeed} · TURN ${a.turnRate} · FUEL ${a.fuel}</span>`;
    card.addEventListener("click", () => {
      game.audio?.click();
      game.aircraftId = id;
      game.spec = aircraftById(id);
      document.querySelectorAll("#aircraft-cards .card").forEach((c) => c.classList.toggle("sel", c.dataset.id === id));
      buildPlane();
      placePlaneOnRunway();
    });
    acBox.appendChild(card);
  }
  const msBox = document.getElementById("mission-cards");
  for (const id of MISSION_ORDER) {
    const m = MISSIONS[id];
    const card = document.createElement("button");
    card.className = "card" + (id === game.missionId ? " sel" : "");
    card.dataset.id = id;
    const best = game.best[id];
    card.innerHTML = `<b>${m.name}</b><small>${m.goal}</small>
      <span class="best">${m.rings} rings · ${Math.floor(m.timeLimit / 60)}:${String(m.timeLimit % 60).padStart(2, "0")} · ${m.weather}${best ? ` · BEST ${best}` : ""}</span>`;
    card.addEventListener("click", () => {
      game.audio?.click();
      game.missionId = id;
      document.querySelectorAll("#mission-cards .card").forEach((c) => c.classList.toggle("sel", c.dataset.id === id));
      rebuildWeather();
      placePlaneOnRunway();
    });
    msBox.appendChild(card);
  }
}

function rebuildWeather() {
  if (game.weather) scene.remove(game.weather.group);
  game.weather = buildSky(scene, missionById(game.missionId).weather);
  scene.fog.color.set(missionById(game.missionId).weather === "storm" ? 0x6b7a8c : 0xf2a56b);
  scene.background.set(missionById(game.missionId).weather === "storm" ? 0x5a6b7d : 0xf7b06a);
}

function placePlaneOnRunway() {
  const r = WORLD.runway;
  game.flight = createFlightState(game.spec, { x: r.x, y: groundHeight(r.x, r.z) + 0.4, z: r.z, heading: r.heading });
  game.mission = createMission(game.missionId, SEED);
  buildRings();
  updateBeacon();
  syncPlaneMesh(0);
}

function syncPlaneMesh(dt) {
  const f = game.flight;
  const hRad = (f.heading * Math.PI) / 180;
  game.plane.position.set(f.x, f.y, f.z);
  game.plane.rotation.order = "YXZ";
  game.plane.rotation.y = -hRad;
  game.plane.rotation.x = f.pitch;
  game.plane.rotation.z = -f.roll;
  // Cockpit panel rides with the plane, just ahead of the pilot's eyes:
  // far enough forward to clear the bow, low enough to sit in the bottom
  // third like a dashboard, scaled down so it does not swallow the view.
  // (First it sat AT the eye and was invisible; then 2.2 m ahead at full
  // size and it filled the frame — both found by the screenshot checks.)
  const eye = new THREE.Vector3(0, 0.55, -0.2);
  eye.applyAxisAngle(new THREE.Vector3(0, 1, 0), -hRad);
  game.panel.position.set(f.x + eye.x, f.y + eye.y, f.z + eye.z);
  game.panel.rotation.order = "YXZ";
  game.panel.rotation.y = -hRad;
  game.panel.rotation.x = f.pitch;
  game.panel.rotation.z = -f.roll;
  game.panel.visible = rig.mode === "cockpit";
  animateAircraft(game.plane, f.speed, game.spec.maxSpeed, dt, game.time);
}

function startSortie() {
  game.audio.resume();
  game.audio.setMenuMusic(false);
  game.audio.click();
  document.getElementById("menu").style.display = "none";
  document.getElementById("results").style.display = "none";
  game.hud.el.style.display = "block";
  spawnFlight();
  syncPlaneMesh(0);
  rig.snapNext = true;
  game.state = "fly";
  showBanner(game.hud, game.mission.def.goal, 5000);
}

function endSortie(title, lines) {
  game.state = game.flight.crashed ? "crashed" : "done";
  const best = game.best[game.missionId] || 0;
  if (game.mission.score > best) {
    game.best[game.missionId] = game.mission.score;
    saveBest();
  }
  document.getElementById("result-title").textContent = title;
  document.getElementById("result-lines").innerHTML = lines;
  document.getElementById("results").style.display = "flex";
  game.hud.el.style.display = "none";
}

function showResults() {
  const m = game.mission, f = game.flight;
  const crashed = f.crashed;
  const title = crashed ? "CRASHED — sortie lost" : `Sortie complete — grade ${m.grade || "—"}`;
  const lines = [
    `Mission: ${m.def.name} · Aircraft: ${game.spec.name}`,
    `Score: <b>${m.score}</b> pts &nbsp;·&nbsp; Best on this machine: ${game.best[m.def.id] || m.score}`,
    `Rings: ${m.ringsHit}/${m.rings.length} (grazes ${m.grazes}) · Combo best x${Math.max(1, m.combo)}`,
    `Time: ${Math.round(m.elapsed)}s / ${m.def.timeLimit}s · Fuel left: ${Math.round(f.fuel)} · Hull: ${Math.max(0, 100 - Math.round(f.damage))}%`,
    m.message,
  ].join("<br>");
  endSortie(title, lines);
}

// ---------- Autopilot (shot mode + headless playtest only) ----------
// Flies a line THROUGH each ring (aims 120 m past it along the course, so
// it never orbits the ring) and flares onto the strip for the landing.
function autopilotInput() {
  const f = game.flight, m = game.mission;
  const ringsDone = m.nextRing >= m.rings.length;
  let tx, tz, wantAlt;
  if (!ringsDone) {
    const r = m.rings[m.nextRing];
    const nxt = m.rings[m.nextRing + 1] || { x: WORLD.runway.x, y: 40, z: WORLD.runway.z };
    const dx = nxt.x - r.x, dz = nxt.z - r.z;
    const len = Math.hypot(dx, dz) || 1;
    // Far out: steer at the ring itself for a clean intercept. Only once
    // the plane is close (45 m) aim past it along the course, so the line
    // runs through the ring instead of orbiting a point beyond it.
    const distToRing = Math.hypot(r.x - f.x, r.z - f.z);
    if (distToRing > 45) {
      tx = r.x; tz = r.z;
    } else {
      tx = r.x + (dx / len) * 80;
      tz = r.z + (dz / len) * 80;
    }
    wantAlt = r.y;
  } else {
    // Landing as waypoints, flown with the same aim-at-point controller
    // that flies the rings: a gate 600 m before the threshold at 80 m, a
    // mid-final 250 m out at 25 m, then the strip itself at deck height.
    // (Line-following the centreline oscillated: the plane kept crossing
    // the threshold line off-axis and skimming the sea instead of landing.)
    if (!game.landingWps) {
      const raw = landingTarget(m.def.id, m.phase);
      const tgt = raw.radius
        ? { x: raw.x, z: raw.z, heading: 0, length: 52, width: 52 }
        : raw;
      const a = ((tgt.heading || 0) * Math.PI) / 180;
      const ax = Math.sin(a), az = -Math.cos(a);
      const gy = groundHeight(tgt.x, tgt.z);
      const thx = tgt.x - ax * (tgt.length / 2), thz = tgt.z - az * (tgt.length / 2);
      // The glide reaches the deck `off` metres past the threshold (a
      // quarter of the strip, capped at 100 m), so a plane tracking it
      // with a small error still touches down ON the strip, not on the
      // corridor 15 m short of it. The waypoint altitudes sit on the
      // same line, so the handoff to the final is seamless.
      const off = Math.min(100, tgt.length * 0.25);
      game.sTouch = -tgt.length / 2 + off;
      game.landingGy = gy;
      game.landingTgt = tgt;
      game.landingWps = [
        { x: thx - ax * 600, y: gy + (600 + off) * 0.08, z: thz - az * 600 },
        { x: thx - ax * 400, y: gy + (400 + off) * 0.08, z: thz - az * 400 },
        { x: thx - ax * 250, y: gy + (250 + off) * 0.08, z: thz - az * 250 },
        { x: thx - ax * 100, y: gy + (100 + off) * 0.08, z: thz - az * 100 },
        { x: tgt.x + ax * 100, y: gy + 0.5, z: tgt.z + az * 100 },
      ];
      game.landingWp = 0;
    }
    const lastWp = game.landingWps.length - 1;
    const wp = game.landingWps[Math.min(game.landingWp, lastWp)];
    // Proximity switch only, with a speed-scaled radius: the "next is
    // nearer" rule collapsed the whole collinear chain in one frame (each
    // successive waypoint is closer to a plane approaching from the far
    // end). Turn radius is ~80 m at any speed, so 80 m + speed margin.
    if (game.landingWp < lastWp) {
      const dCur = Math.hypot(wp.x - f.x, wp.y - f.y, wp.z - f.z);
      if (dCur < Math.max(80, f.speed * 1.5)) game.landingWp++;
    }
    if (game.landingWp >= 2) {
      // Final: fly DOWN the centreline, not at a point. Aiming at a point
      // 100 m past the centre makes the plane orbit it at turn radius and
      // never touch down. Instead aim 600 m past the strip so the heading
      // stays on the line, and descend a 3% glide to the deck.
      const raw = landingTarget(m.def.id, m.phase);
      const tgt = raw.radius
        ? { x: raw.x, z: raw.z, heading: 0, length: 52, width: 52 }
        : raw;
      const a = ((tgt.heading || 0) * Math.PI) / 180;
      const ax = Math.sin(a), az = -Math.cos(a);
      const s = (f.x - tgt.x) * ax + (f.z - tgt.z) * az;
      const lat = Math.abs((f.x - tgt.x) * az - (f.z - tgt.z) * ax);
      // If the plane is well past the far end, far off the centreline, or
      // past the threshold while still high (a botched final), re-fly the
      // pattern from the gate instead of orbiting the far aim point. The
      // far-end margin is 80 m so a plane 2 m above the deck on the roll
      // gets its touchdown instead of a go-around.
      if (s > tgt.length / 2 + 80 || lat > 150 || (s > -tgt.length / 2 && f.y > groundHeight(tgt.x, tgt.z) + 40)) {
        game.landingWp = 0;
        tx = game.landingWps[0].x; tz = game.landingWps[0].z;
        wantAlt = game.landingWps[0].y;
      } else {
        // Glide as a function of the signed distance s, NOT the clamped
        // distance-to-threshold: past the threshold dTh is 0, which froze
        // the target at 20 m and the plane never descended. The glide
        // reaches the deck at sTouch, 100 m past the threshold.
        const off = Math.min(100, tgt.length * 0.25);
        const sTouch = -tgt.length / 2 + off;
        tx = tgt.x + ax * 600; tz = tgt.z + az * 600;
        wantAlt = groundHeight(tgt.x, tgt.z) + Math.max(0.5, (sTouch - s) * 0.08);
      }
    } else {
      tx = wp.x; tz = wp.z; wantAlt = wp.y;
    }
  }
  const dx = tx - f.x, dz = tz - f.z;
  const dist = Math.hypot(dx, dz);
  const wantHeading = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const dh = ((wantHeading - f.heading + 540) % 360) - 180;
  const altErr = wantAlt - f.y;
  // Landing: cruise back to the gate, then a slow approach (stall x1.35)
  // once on the pattern, so the plane can actually follow the glide
  // instead of overshooting it at 44 m/s and resetting forever.
  const wantSpeed = ringsDone
    ? (game.landingWps && game.landingWp >= 1
        ? game.spec.stallSpeed * 1.35
        : game.spec.cruiseSpeed)
    : (dist < 150 ? game.spec.stallSpeed * 1.35 : game.spec.cruiseSpeed);
  const drive = {
    pitch: Math.max(-1, Math.min(1, altErr * 0.025 + (f.airborne ? 0 : 0.15))),
    roll: Math.max(-0.8, Math.min(0.8, -dh * 0.015)),
    throttleDelta: f.speed < wantSpeed ? 1 : -0.4,
    brake: false,
  };
  // On the ground, rotate: a nose-down landing command after a wrong-place
  // touchdown would otherwise roll the plane around the island forever.
  if (!f.airborne) {
    drive.pitch = 0.5;
    drive.throttleDelta = 1;
  }
  // On the final (waypoint 2 onward): a stronger altitude gain so the
  // plane tracks the glide tightly instead of floating 2-3 m above the
  // deck until it runs past a short strip. Sink up to ~3.6 m/s is safe
  // (crash needs >9, or >4.5 while fast); throttle stays up, so no stall.
  // Past the touchdown point and within 5 m of the deck, settle firmly:
  // ground effect (+0.4 m/s at 1 m AGL) otherwise beats the small pitch
  // correction and the plane floats 0.6 m above the deck forever.
  if (ringsDone && game.landingWps && game.landingWp >= 2) {
    const lt = game.landingTgt;
    const la = ((lt.heading || 0) * Math.PI) / 180;
    const sNow = (f.x - lt.x) * Math.sin(la) + (f.z - lt.z) * -Math.cos(la);
    if (sNow > game.sTouch && f.y < game.landingGy + 5) {
      drive.pitch = -0.25;
    } else {
      drive.pitch = Math.max(-0.25, Math.min(0.15, altErr * 0.05));
    }
  }
  // Stall protection: never let the speed decay below 1.3x stall while
  // airborne, whatever the waypoint logic wants.
  if (f.airborne && f.speed < game.spec.stallSpeed * 1.3) {
    drive.throttleDelta = 1;
  }
  return drive;
}

// ---------- Main loop ----------
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;

  // Weather + lighthouse always animate.
  if (game.weather) updateWeather(game.weather, dt, game.time, camera.position);
  if (game.island) {
    game.island.beamGroup.rotation.y = game.time * 0.5;
    game.island.windsockCone.rotation.y = Math.sin(game.time * 0.7) * 0.4;
  }
  if (game.beacon) {
    const s = 1 + Math.sin(game.time * 3) * 0.15;
    game.beacon.scale.setScalar(s);
    game.beacon.material.opacity = 0.55 + Math.sin(game.time * 3) * 0.25;
  }

  if (game.state === "fly") {
    const input = game.input.poll();
    // Hot keys.
    if (game.input.consume("KeyC")) { const mode = cycleCamera(rig); showBanner(game.hud, "Camera: " + mode, 1500); }
    if (game.input.consume("KeyP")) {
      game.state = "paused";
      showBanner(game.hud, "PAUSED — press P to resume", 60000);
    }
    if (game.input.consume("KeyR")) { startSortie(); return; }
    if (game.input.consume("KeyM")) { backToMenu(); return; }
    for (let i = 0; i < 5; i++) {
      if (game.input.consume("Digit" + (i + 1))) { game.missionId = MISSION_ORDER[i]; startSortie(); return; }
    }

    const drive = window.__tidewindAutopilot ? autopilotInput() : input;
    gustWind(missionById(game.missionId).weather, game.time, game.wind);
    const events = stepFlight(game.flight, game.spec, drive, game.wind, dt);
    const mEvents = updateMission(game.mission, game.flight, dt);
    handleEvents([...events, ...mEvents]);
    syncPlaneMesh(dt);
    updateCamera(rig, game.plane, game.flight, dt, game.time);
    updateHud(game.hud, game.flight, game.spec, game.mission);
    game.audio.updateEngine(game.flight.throttle, game.flight.speed, game.flight.airborne);
    if (game.flight.stallWarn && game.time - game.lastWarnBeep > 0.9) {
      game.audio.warn();
      game.lastWarnBeep = game.time;
    }
    if (game.mission.messageTimer > 0 && game.mission.message) {
      showBanner(game.hud, game.mission.message, 1200);
      game.mission.messageTimer = 0;
    }
    if (game.flight.crashed) {
      game.audio.crash();
      showResults();
    } else if (game.mission.phase === "done" || game.mission.phase === "failed") {
      if (game.mission.phase === "done") game.audio.pickup();
      showResults();
    }
  } else if (game.state === "paused") {
    if (game.input.consume("KeyP")) {
      game.state = "fly";
      showBanner(game.hud, "Resumed", 1200);
    }
    if (game.input.consume("KeyR")) { startSortie(); return; }
    if (game.input.consume("KeyM")) { backToMenu(); return; }
  } else if (game.state === "shot") {
    // Frozen pose for the screenshot: camera + HUD only.
    updateCamera(rig, game.plane, game.flight, dt, game.time);
    updateHud(game.hud, game.flight, game.spec, game.mission);
  } else if (game.state === "menu") {
    // Slow orbit around the parked plane behind the menu.
    const t = game.time * 0.08;
    camera.position.set(
      game.flight.x + Math.cos(t) * 26,
      game.flight.y + 9,
      game.flight.z + Math.sin(t) * 26
    );
    camera.lookAt(game.flight.x, game.flight.y + 1, game.flight.z);
    syncPlaneMesh(dt);
  }

  // Ring visuals: next ring glows gold, passed rings go green and dim.
  if (game.ringsGroup) {
    game.ringsGroup.children.forEach((torus) => {
      const i = torus.userData.index;
      const r = game.mission.rings[i];
      if (r.passed) {
        torus.material.color.setHex(0x22c55e);
        torus.material.emissive.setHex(0x0a5c22);
        torus.material.opacity = 0.45;
        torus.material.transparent = true;
      } else if (i === game.mission.nextRing) {
        const pulse = 0.7 + Math.sin(game.time * 4) * 0.4;
        torus.material.color.setHex(0xffd166);
        torus.material.emissive.setHex(0xa86a00);
        torus.material.emissiveIntensity = pulse;
        torus.scale.setScalar(1 + Math.sin(game.time * 4) * 0.03);
      }
    });
  }

  renderer.render(scene, camera);
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev === "ring") game.audio.ring(game.mission.combo);
    else if (ev === "graze") game.audio.graze();
    else if (ev === "landed" || ev === "hard-landing") game.audio.thud();
    else if (ev === "crash" || ev === "crash-terrain") game.audio.crash();
    else if (ev === "pickup" || ev === "pickup-start") game.audio.pickup();
    else if (ev === "landed-wrong-place") {
      // Let the pilot take off and try the strip again.
      game.flight.landed = false;
    } else if (ev === "delivered" || ev === "finished") {
      game.audio.pickup();
    }
    if (ev === "pickup") {
      // Wheels-up again: clear the landed flag so the plane can depart,
      // and reset the landing waypoints for the new target (hospital pad).
      game.flight.landed = false;
      game.landingWps = null;
      game.landingWp = 0;
      updateBeacon();
    }
  }
  if (events.includes("takeoff")) showBanner(game.hud, "Airborne!", 2000);
}

function backToMenu() {
  game.state = "menu";
  game.audio.setMenuMusic(true);
  document.getElementById("results").style.display = "none";
  document.getElementById("menu").style.display = "flex";
  game.hud.el.style.display = "none";
  placePlaneOnRunway();
  rig.mode = "chase";
}

// ---------- Public hooks for the builder / playtest ----------
game.selectAircraft = (id) => {
  game.aircraftId = id;
  game.spec = aircraftById(id);
  buildPlane();
};
game.selectMission = (id) => {
  game.missionId = id;
  game.mission = createMission(id, SEED);
  buildRings();
  updateBeacon();
  rebuildWeather();
};
game.setCamera = (mode) => { rig.mode = mode; rig.snapNext = true; };

// ---------- Boot ----------
function boot() {
  game.audio = createAudio();
  game.hud = buildHud();
  game.input = createInput();
  buildWorld();
  buildPlane();
  buildMenuCards();
  placePlaneOnRunway();
  game.audio.setMenuMusic(true);

  document.getElementById("fly-btn").addEventListener("click", startSortie);
  document.getElementById("again-btn").addEventListener("click", startSortie);
  document.getElementById("menu-btn").addEventListener("click", backToMenu);

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  window.__tidewind = {
    game,
    get state() { return game.state; },
    get flight() { return game.flight; },
    get mission() { return game.mission; },
    start: startSortie,
    setAutopilot(on) { window.__tidewindAutopilot = !!on; },
  };

  if (SHOT) {
    game.hud.el.style.display = "block";
    document.getElementById("menu").style.display = "none";
    const ok = applyShot(game, SHOT);
    if (!ok) document.getElementById("menu").style.display = "flex";
    syncPlaneMesh(0);
    rig.snapNext = true;
    updateCamera(rig, game.plane, game.flight, 0.016, 0);
    updateHud(game.hud, game.flight, game.spec, game.mission);
  }

  requestAnimationFrame(loop);
}

boot();
