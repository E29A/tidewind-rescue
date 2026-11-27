// Tidewind Rescue — missions.js
// The five missions: ring courses, the rescue pickup/delivery chain, the
// timer, combos and scoring. A mission is data + a small state machine;
// the renderer only draws what this file reports.
import { MISSIONS, WORLD, FLIGHT } from "./config.js";
import { groundHeight } from "./island.js";
import { mulberry32 } from "./random.js";
import { padDistance, landingQuality } from "./physics.js";

function ring(x, y, z) {
  return { x, y, z, passed: false, graze: false };
}

export function ringCourse(missionId, seed) {
  const rand = mulberry32(seed * 31 + 7);
  const rings = [];
  if (missionId === "ringrun") {
    // A long S-curve out over the coast, climbing, then home to the runway.
    // The first ring sits ~300 m ahead of the runway so the pilot can line
    // up after takeoff instead of turning onto a ring above the threshold.
    // Gentle S (120 m amplitude): a jittery course is unflyable at 40 m/s.
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const x = 40 + t * 1050 - Math.sin(t * Math.PI * 2) * 60;
      const z = 120 - Math.sin(t * Math.PI * 1.5) * 120 + t * 260;
      const y = 70 + Math.sin(t * Math.PI) * 55 + rand() * 14;
      rings.push(ring(x, y, z));
    }
  } else if (missionId === "slalom") {
    // Low gates threading the cliff ridge, one after another.
    for (let i = 0; i < 12; i++) {
      const x = 120 + i * 80;
      const z = -420 + Math.sin(i * 0.9) * 40;
      const y = groundHeight(x, z) + 26 + rand() * 8;
      rings.push(ring(x, y, z));
    }
  } else if (missionId === "precision") {
    // A descending approach line onto Runway 27.
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const x = -260 - (1 - t) * 620;
      const z = 120 + Math.sin(i * 1.3) * 45;
      const y = 150 - t * 125;
      rings.push(ring(x, y, z));
    }
  } else if (missionId === "rescue") {
    // Guide rings from the runway out to the beach islet.
    const pts = [[-80, 90, 260], [180, 110, 420], [420, 90, 540], [560, 60, 610]];
    for (const [x, y, z] of pts) rings.push(ring(x, y, z));
  } else {
    // Storm delivery: rings arcing to the lighthouse islet. The first ring
    // sits ~300 m along the course so the pilot can line up after takeoff.
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const x = -420 - t * 360 + Math.sin(t * Math.PI) * 60;
      const z = -135 - t * 600 + Math.sin(t * Math.PI * 2) * 50;
      const y = 90 + Math.sin(t * Math.PI) * 40 + rand() * 12;
      rings.push(ring(x, y, z));
    }
  }
  return rings;
}

export function landingTarget(missionId, phase) {
  if (missionId === "rescue") {
    return phase === "deliver" ? WORLD.hospitalPad : WORLD.beachStrip;
  }
  if (missionId === "storm") return WORLD.lighthouseStrip;
  return WORLD.runway;
}

export function createMission(missionId, seed) {
  const def = MISSIONS[missionId];
  return {
    def,
    rings: ringCourse(missionId, seed),
    nextRing: 0,
    phase: "fly", // fly | pickup | deliver | done | failed
    score: 0,
    combo: 0,
    comboTimer: 0,
    elapsed: 0,
    ringsHit: 0,
    grazes: 0,
    pickupTimer: 0,
    deliverGrace: 0,
    passenger: false,
    landingScore: 0,
    message: def.goal,
    messageTimer: 6,
  };
}

// Returns event strings for the frame: ring, graze, pickup, delivered, done...
export function updateMission(m, s, dt) {
  const events = [];
  if (m.phase === "done" || m.phase === "failed") return events;
  m.elapsed += dt;
  m.comboTimer = Math.max(0, m.comboTimer - dt);
  if (m.comboTimer === 0) m.combo = 0;
  m.messageTimer = Math.max(0, m.messageTimer - dt);

  if (m.elapsed > m.def.timeLimit) {
    m.phase = "failed";
    m.message = "Out of time — the sortie ends.";
    events.push("timeout");
    return events;
  }

  // Ring passing: within the torus radius counts full, graze ring half.
  const r = m.rings[m.nextRing];
  if (r && m.phase !== "pickup") {
    const d = Math.hypot(s.x - r.x, s.y - r.y, s.z - r.z);
    if (d < FLIGHT.ringRadius) {
      r.passed = true;
      m.nextRing++;
      m.ringsHit++;
      m.combo++;
      m.comboTimer = FLIGHT.comboWindow;
      const mult = 1 + 0.1 * Math.min(m.combo - 1, 5);
      const pts = Math.round(m.def.score.ring * mult);
      m.score += pts;
      m.message = `Ring ${m.ringsHit}/${m.rings.length} — +${pts}${m.combo > 1 ? ` (combo x${m.combo})` : ""}`;
      m.messageTimer = 3;
      events.push("ring");
      if (m.nextRing >= m.rings.length && m.def.id !== "rescue") {
        m.message = "All rings! Now land on the strip.";
        m.messageTimer = 5;
      }
    } else if (d < FLIGHT.ringRadius + FLIGHT.grazeExtra && !r.graze) {
      r.graze = true;
      m.grazes++;
      m.score += m.def.score.graze;
      m.message = `Graze — +${m.def.score.graze}`;
      m.messageTimer = 2;
      events.push("graze");
    }
  }

  // Rescue chain: land on the beach, wait for the hiker, then deliver.
  if (m.def.id === "rescue") {
    if (m.phase === "fly" && s.landed && m.nextRing >= m.rings.length) {
      const tgt = WORLD.beachStrip;
      const d = padDistance(s, tgt);
      if (d.along < tgt.length / 2 && d.across < tgt.width) {
        m.phase = "pickup";
        m.pickupTimer = 2.5;
        m.message = "You are down — the hiker is running to the plane…";
        m.messageTimer = 3;
        events.push("pickup-start");
      } else {
        // Down but off the strip (a water landing counts as landed too):
        // let the pilot take off and try again instead of freezing here.
        m.message = "Landed — but not on the beach strip. Take off and try again.";
        m.messageTimer = 4;
        events.push("landed-wrong-place");
      }
    }
    if (m.phase === "pickup") {
      m.pickupTimer -= dt;
      if (m.pickupTimer <= 0 && !s.airborne) {
        m.passenger = true;
        m.phase = "deliver";
        m.deliverGrace = 1; // the plane is still sitting on the beach: the
        // deliver check below must not fire on this same frame
        m.score += m.def.score.pickup;
        m.message = "Hiker aboard! Deliver them to the hospital pad.";
        m.messageTimer = 5;
        events.push("pickup");
      } else if (s.airborne) {
        m.phase = "fly"; // took off too early — go back and land again
        m.message = "Too soon — land on the beach strip to pick up the hiker.";
        m.messageTimer = 4;
      }
    }
    if (m.deliverGrace > 0) m.deliverGrace -= dt;
    if (m.phase === "deliver" && s.landed && m.deliverGrace <= 0) {
      const d = padDistance(s, WORLD.hospitalPad);
      if (d.radial < WORLD.hospitalPad.radius) {
        finishMission(m, s, WORLD.hospitalPad);
        events.push("delivered");
      } else {
        m.message = "Landed — but not on the hospital pad. Take off and try again.";
        m.messageTimer = 4;
        events.push("landed-wrong-place");
      }
    }
  }

  // Normal missions finish on a landing after the rings are done.
  if (m.def.id !== "rescue" && m.phase === "fly" && s.landed && m.nextRing >= m.rings.length) {
    const tgt = landingTarget(m.def.id, "fly");
    const d = padDistance(s, tgt);
    const onStrip = tgt.radius
      ? d.radial < tgt.radius
      : d.along < tgt.length / 2 + 20 && d.across < tgt.width + 10;
    if (onStrip) {
      finishMission(m, s, tgt);
      events.push("finished");
    } else {
      m.message = "Landed — but not on the strip. Take off and try again.";
      m.messageTimer = 4;
      // Let the player take off again: clear the landed flag via the caller.
      events.push("landed-wrong-place");
    }
  }
  return events;
}

function finishMission(m, s, target) {
  const d = padDistance(s, target);
  const centre = target.radius ? d.radial : Math.max(d.across, Math.abs(d.along) / 4);
  const q = landingQuality(s, target, centre);
  const base = m.def.score.landing;
  const landingPts = Math.round(base * (0.4 + 0.6 * q));
  m.landingScore = landingPts;
  const timeLeft = Math.max(0, m.def.timeLimit - m.elapsed);
  const timePts = Math.round(timeLeft * m.def.score.timeBonus);
  const fuelPts = Math.round((s.fuel / 100) * 100 * m.def.score.fuelBonus / 10);
  let deliveryPts = 0;
  if (m.def.id === "rescue") deliveryPts = m.def.score.delivery;
  m.score += landingPts + timePts + fuelPts + deliveryPts;
  m.phase = "done";
  const grade = m.score >= 2600 ? "S" : m.score >= 2100 ? "A" : m.score >= 1600 ? "B" : m.score >= 1100 ? "C" : "D";
  m.grade = grade;
  m.message = `Sortie complete — grade ${grade}, ${m.score} pts (landing ${landingPts}, time ${timePts}, fuel ${fuelPts}${deliveryPts ? `, delivery ${deliveryPts}` : ""})`;
  m.messageTimer = 30;
}

export function missionProgress(m) {
  return {
    rings: `${m.ringsHit}/${m.rings.length}`,
    score: m.score,
    timeLeft: Math.max(0, Math.ceil(m.def.timeLimit - m.elapsed)),
    phase: m.phase,
    combo: m.combo,
  };
}
