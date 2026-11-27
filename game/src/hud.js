// Tidewind Rescue — hud.js
// Everything the pilot reads: altitude / speed / heading on the top bar,
// a compass strip, fuel and damage bars, mission progress, a live minimap
// and a lit instrument cluster (artificial horizon + dials) at the bottom.
// All DOM + one 2D canvas — no WebGL cost, always readable.
import { WORLD } from "./config.js";

export function buildHud() {
  const hud = document.createElement("div");
  hud.id = "hud";
  hud.innerHTML = `
    <div id="topbar">
      <div class="tb"><span class="lbl">ALT</span><span id="hud-alt">0</span><span class="unit">ft</span></div>
      <div class="tb"><span class="lbl">SPD</span><span id="hud-spd">0</span><span class="unit">kt</span></div>
      <div class="tb"><span class="lbl">HDG</span><span id="hud-hdg">090</span><span class="unit">°</span></div>
      <div class="tb"><span class="lbl">THR</span><span id="hud-thr">0</span><span class="unit">%</span></div>
      <div class="tb"><span class="lbl">SCORE</span><span id="hud-score">0</span></div>
    </div>
    <div id="compass"><canvas id="compass-canvas" width="420" height="30"></canvas></div>
    <div id="mission-box">
      <div id="mission-name">—</div>
      <div id="mission-rings">Rings 0/0</div>
      <div id="mission-time">5:00</div>
    </div>
    <div id="gauges">
      <div class="gauge"><span class="lbl">FUEL</span><div class="bar"><div id="fuel-fill"></div></div></div>
      <div class="gauge"><span class="lbl">HULL</span><div class="bar"><div id="hull-fill"></div></div></div>
    </div>
    <canvas id="minimap" width="170" height="170"></canvas>
    <canvas id="instruments" width="300" height="110"></canvas>
    <div id="banner"></div>
    <div id="warn"></div>`;
  document.body.appendChild(hud);
  return {
    el: hud,
    alt: hud.querySelector("#hud-alt"),
    spd: hud.querySelector("#hud-spd"),
    hdg: hud.querySelector("#hud-hdg"),
    thr: hud.querySelector("#hud-thr"),
    score: hud.querySelector("#hud-score"),
    compass: hud.querySelector("#compass-canvas"),
    missionName: hud.querySelector("#mission-name"),
    missionRings: hud.querySelector("#mission-rings"),
    missionTime: hud.querySelector("#mission-time"),
    fuelFill: hud.querySelector("#fuel-fill"),
    hullFill: hud.querySelector("#hull-fill"),
    minimap: hud.querySelector("#minimap"),
    instruments: hud.querySelector("#instruments"),
    banner: hud.querySelector("#banner"),
    warn: hud.querySelector("#warn"),
  };
}

export function showBanner(hud, text, ms = 3000) {
  hud.banner.textContent = text;
  hud.banner.style.opacity = "1";
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => { hud.banner.style.opacity = "0"; }, ms);
}

function drawCompass(hud, heading) {
  const c = hud.compass.getContext("2d");
  c.clearRect(0, 0, 420, 30);
  c.fillStyle = "rgba(8,14,24,0.55)";
  c.fillRect(0, 0, 420, 30);
  c.font = "bold 13px monospace";
  c.textAlign = "center";
  const labels = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  // Ticks every 15 degrees; labels only every 45 so nothing collides.
  for (let d = -180; d <= 180; d += 15) {
    const h = ((Math.round(heading) + d) % 360 + 360) % 360;
    const x = 210 + d * 2.1;
    if (h % 45 === 0) {
      c.fillStyle = "#ffd166";
      c.fillText(labels[h], x, 20);
    } else {
      c.fillStyle = "#cfe8ff";
      c.fillRect(x - 1, 8, 2, 8);
    }
  }
  c.fillStyle = "#ff5a3c";
  c.fillRect(208, 0, 4, 30);
}

function drawMinimap(hud, flight, mission) {
  const c = hud.minimap.getContext("2d");
  const S = 170, scale = S / 2200;
  c.clearRect(0, 0, S, S);
  c.fillStyle = "rgba(10,26,40,0.6)";
  c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); c.fill();
  c.save();
  c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); c.clip();
  const px = (x) => S / 2 + x * scale;
  const pz = (z) => S / 2 + z * scale;
  // Sea + island blobs.
  c.fillStyle = "#1d6f8e";
  c.fillRect(0, 0, S, S);
  c.fillStyle = "#5d8a4a";
  c.beginPath(); c.arc(px(0), pz(0), 950 * scale, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(px(620), pz(640), 250 * scale, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(px(-720), pz(-620), 230 * scale, 0, Math.PI * 2); c.fill();
  // Runways.
  c.strokeStyle = "#e8e8e8"; c.lineWidth = 2;
  c.beginPath(); c.moveTo(px(-470), pz(120)); c.lineTo(px(-50), pz(120)); c.stroke();
  c.beginPath(); c.moveTo(px(576), pz(762)); c.lineTo(px(664), pz(518)); c.stroke();
  // Rings: next one gold, rest pale.
  mission.rings.forEach((r, i) => {
    c.fillStyle = i === mission.nextRing ? "#ffd166" : "rgba(255,255,255,0.5)";
    c.beginPath(); c.arc(px(r.x), pz(r.z), i === mission.nextRing ? 5 : 3, 0, Math.PI * 2); c.fill();
  });
  // Hospital pad.
  c.fillStyle = "#f43f5e";
  c.beginPath(); c.arc(px(WORLD.hospitalPad.x), pz(WORLD.hospitalPad.z), 4, 0, Math.PI * 2); c.fill();
  // The plane.
  const h = (flight.heading * Math.PI) / 180;
  c.save();
  c.translate(px(flight.x), pz(flight.z));
  c.rotate(h);
  c.fillStyle = "#ffffff";
  c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 6); c.lineTo(0, 3); c.lineTo(-5, 6); c.closePath(); c.fill();
  c.restore();
  c.restore();
}

function drawInstruments(hud, flight, spec) {
  const c = hud.instruments.getContext("2d");
  const W = 300, H = 110;
  c.clearRect(0, 0, W, H);
  c.fillStyle = "rgba(8,14,24,0.62)";
  c.fillRect(0, 0, W, H);
  // Artificial horizon (left).
  const cx = 55, cy = 55, R = 42;
  c.save();
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.clip();
  c.translate(cx, cy);
  c.rotate(-flight.roll);
  c.translate(0, flight.pitch * 60);
  c.fillStyle = "#3b82f6"; c.fillRect(-R, -R * 2, R * 2, R * 2);
  c.fillStyle = "#b45309"; c.fillRect(-R, 0, R * 2, R * 2);
  c.strokeStyle = "#ffffff"; c.lineWidth = 2;
  c.beginPath(); c.moveTo(-R, 0); c.lineTo(R, 0); c.stroke();
  c.restore();
  c.strokeStyle = "#ffd166"; c.lineWidth = 2;
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
  c.fillStyle = "#ffd166";
  c.fillRect(cx - 16, cy - 1, 12, 3); c.fillRect(cx + 4, cy - 1, 12, 3);
  // Airspeed dial (middle).
  drawDial(c, 150, 55, 40, flight.speed / spec.maxSpeed, "KT", Math.round(flight.speed * 1.94));
  // Altitude dial (right).
  const altFt = Math.max(0, flight.y * 3.28);
  drawDial(c, 245, 55, 40, Math.min(1, altFt / 1500), "FT", Math.round(altFt));
}

function drawDial(c, cx, cy, R, frac, label, value) {
  c.strokeStyle = "#7dd3fc"; c.lineWidth = 3;
  c.beginPath(); c.arc(cx, cy, R, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
  c.strokeStyle = "#ffd166"; c.lineWidth = 4;
  c.beginPath(); c.arc(cx, cy, R, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5); c.stroke();
  c.fillStyle = "#ffffff";
  c.font = "bold 16px monospace"; c.textAlign = "center";
  c.fillText(String(value), cx, cy + 2);
  c.font = "10px monospace"; c.fillStyle = "#7dd3fc";
  c.fillText(label, cx, cy + 18);
}

export function updateHud(hud, flight, spec, mission) {
  const altFt = Math.max(0, Math.round(flight.y * 3.28));
  hud.alt.textContent = altFt;
  hud.spd.textContent = Math.round(flight.speed * 1.94);
  hud.hdg.textContent = String(Math.round(((flight.heading % 360) + 360) % 360)).padStart(3, "0");
  hud.thr.textContent = Math.round(flight.throttle * 100);
  hud.score.textContent = mission.score;
  hud.missionName.textContent = `${mission.def.name} — ${mission.def.goal}`;
  hud.missionRings.textContent = `Rings ${mission.ringsHit}/${mission.rings.length}  ·  Combo x${Math.max(1, mission.combo)}`;
  const tl = Math.max(0, Math.ceil(mission.def.timeLimit - mission.elapsed));
  hud.missionTime.textContent = `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, "0")}`;
  hud.fuelFill.style.width = `${Math.max(0, (flight.fuel / spec.fuel) * 100)}%`;
  hud.fuelFill.style.background = flight.fuel < spec.fuel * 0.15 ? "#ef4444" : "#22c55e";
  hud.hullFill.style.width = `${Math.max(0, 100 - flight.damage)}%`;
  hud.hullFill.style.background = flight.damage > 60 ? "#ef4444" : "#38bdf8";
  const warns = [];
  if (flight.stallWarn) warns.push("STALL");
  if (flight.lowFuelWarn) warns.push("LOW FUEL");
  if (mission.phase === "deliver") warns.push("PASSENGER ABOARD");
  hud.warn.textContent = warns.join("  ·  ");
  hud.warn.style.opacity = warns.length ? "1" : "0";
  drawCompass(hud, flight.heading);
  drawMinimap(hud, flight, mission);
  drawInstruments(hud, flight, spec);
}
