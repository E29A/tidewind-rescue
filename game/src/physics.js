// Tidewind Rescue — physics.js
// The arcade flight model: throttle-chased speed, bank-coupled turns,
// stall, ground effect, gusts, fuel burn and landing/crash judgement.
// Pure math over a plain state object — no renderer in here.
import { clamp, damp } from "./random.js";
import { groundHeight } from "./island.js";

export function createFlightState(spec, spawn) {
  return {
    x: spawn.x, y: spawn.y, z: spawn.z,
    heading: spawn.heading, // degrees, 0 = -Z (north)
    pitch: 0, roll: 0,
    speed: 0, throttle: 0,
    verticalSpeed: 0,
    fuel: spec.fuel, damage: 0,
    airborne: false, landed: false, crashed: false,
    sinkAtTouch: 0, rollAtTouch: 0,
    stallWarn: false, lowFuelWarn: false,
    groundTime: 0,
  };
}

// One fixed step. `input` is { pitch, roll, throttleDelta, brake } in -1..1.
// `wind` is { x, z } gust velocity in m/s. Returns event strings.
export function stepFlight(s, spec, input, wind, dt) {
  const events = [];
  if (s.crashed || s.landed) return events;

  s.throttle = clamp(s.throttle + input.throttleDelta * dt * 0.9, 0, 1);
  const targetSpeed = s.throttle * spec.maxSpeed;
  s.speed = damp(s.speed, targetSpeed, s.airborne ? 0.55 : 1.4, dt);

  // Pitch / roll follow the stick with the aircraft's own rates.
  s.pitch = damp(s.pitch, input.pitch * 0.42, spec.pitchRate * 2.2, dt);
  s.roll = damp(s.roll, input.roll * 0.95, spec.turnRate * 2.4, dt);

  // Banked turn: heading rate grows with bank and with speed.
  const turn = -Math.sin(s.roll) * spec.turnRate * clamp(s.speed / spec.cruiseSpeed, 0.3, 1.4);
  s.heading = (s.heading + turn * dt * (180 / Math.PI) * 0.85) % 360;

  // Lift vs gravity: climb with pitch and speed, sink when slow.
  const hRad = (s.heading * Math.PI) / 180;
  const pRad = s.pitch;
  const liftFactor = clamp(s.speed / spec.stallSpeed, 0, 1.6);
  let climb = Math.sin(pRad) * s.speed * liftFactor;
  if (s.speed < spec.stallSpeed && s.airborne) {
    climb -= (spec.stallSpeed - s.speed) * 0.9; // stall sink
    s.stallWarn = true;
  } else {
    s.stallWarn = false;
  }
  // Ground effect: a cushion in the last few metres (kept gentle so a
  // plane on final can still settle instead of floating forever — a
  // strong cushion held the plane 2 m above a short strip until it ran
  // past the far end, found by the sim).
  const ground = groundHeight(s.x, s.z);
  const agl = s.y - ground;
  if (s.airborne && agl < 6 && s.speed > spec.stallSpeed * 0.8) {
    climb += (6 - agl) * 0.08;
  }
  s.verticalSpeed = climb;

  // Move: forward along heading/pitch, plus wind drift.
  const fx = Math.sin(hRad) * Math.cos(pRad);
  const fz = -Math.cos(hRad) * Math.cos(pRad);
  s.x += (fx * s.speed + wind.x) * dt;
  s.z += (fz * s.speed + wind.z) * dt;
  s.y += climb * dt;

  // Fuel: throttle-hungry, plus a little for speed. Tuned so a full tank
  // lasts roughly a whole mission (Kestrel ~7 min at cruise) — fuel is a
  // decision pressure, not a 3-minute death sentence.
  s.fuel -= (spec.fuelBurn * (0.25 + s.throttle) + s.speed * 0.001) * dt;
  if (s.fuel <= 0) {
    s.fuel = 0;
    s.throttle = 0;
    s.lowFuelWarn = true;
  } else if (s.fuel < spec.fuel * 0.15) {
    s.lowFuelWarn = true;
  } else {
    s.lowFuelWarn = false;
  }

  // Takeoff: rolling fast enough with the nose up leaves the ground.
  if (!s.airborne && s.speed > spec.stallSpeed * 1.05 && s.pitch > 0.08) {
    s.airborne = true;
    events.push("takeoff");
  }

  // Ground contact.
  if (s.y <= ground + 0.4) {
    s.y = ground + 0.4;
    if (s.airborne) {
      s.sinkAtTouch = -climb;
      s.rollAtTouch = Math.abs(s.roll);
      const hard = s.sinkAtTouch > 4.5;
      const fast = s.speed > spec.maxSpeed * 0.62;
      if (s.sinkAtTouch > 9 || (hard && fast)) {
        s.crashed = true;
        s.damage = 100;
        events.push("crash");
      } else {
        s.airborne = false;
        s.landed = true;
        if (hard) {
          s.damage = Math.min(100, s.damage + 22);
          events.push("hard-landing");
        } else {
          events.push("landed");
        }
      }
    } else {
      // Rolling on the ground: brake and drag bleed speed.
      s.speed = damp(s.speed, 0, input.brake ? 2.2 : 0.25, dt);
      s.groundTime += dt;
      if (s.speed < 0.5) s.speed = 0;
    }
    s.pitch = damp(s.pitch, 0, 4, dt);
    s.roll = damp(s.roll, 0, 4, dt);
  } else if (s.airborne) {
    s.landed = false;
  }

  // Terrain strike while flying low into a hill.
  if (s.airborne && s.y < ground + 0.3) {
    s.crashed = true;
    s.damage = 100;
    events.push("crash-terrain");
  }
  return events;
}

// Landing quality 0..1 for scoring: centre, sink, roll and speed all count.
export function landingQuality(s, target, distToCentre) {
  const sinkScore = clamp(1 - Math.max(0, s.sinkAtTouch - 1.5) / 7, 0, 1);
  const rollScore = clamp(1 - s.rollAtTouch / 0.5, 0, 1);
  const centreScore = clamp(1 - distToCentre / (target.width || 34), 0, 1);
  return sinkScore * 0.45 + rollScore * 0.25 + centreScore * 0.3;
}

// Distance from the aircraft to a pad centre, in the pad's own frame.
// Heading convention (same as the flight model): heading 0 faces -Z,
// heading 90 faces +X. Along = (sin a, -cos a), across = (cos a, sin a).
export function padDistance(s, pad) {
  const a = ((pad.heading || 0) * Math.PI) / 180;
  const dx = s.x - pad.x, dz = s.z - pad.z;
  const along = Math.abs(dx * Math.sin(a) - dz * Math.cos(a));
  const across = Math.abs(dx * Math.cos(a) + dz * Math.sin(a));
  return { along, across, radial: Math.hypot(dx, dz) };
}
