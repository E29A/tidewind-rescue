// Tidewind Rescue — shots.js
// Deterministic screenshot poses (?shot=cover|cockpit|slalom|rescue).
// Each pose places the plane, the mission and the camera so the frame
// shows what the brief's first criterion asks for: the aircraft in frame,
// instruments lit, a ring or runway ahead, ALT/SPD/HDG on the HUD.
// The game freezes physics in shot mode — the frame is a still.
export const SHOTS = {
  cover: {
    mission: "ringrun", aircraft: "kestrel", camera: "chase",
    flight: { x: 220, y: 118, z: -20, heading: 125, pitch: 0.02, roll: -0.3, speed: 46, throttle: 0.65 },
    ringsHit: 5, message: "Ring Run — ring 6 of 14 ahead",
  },
  cockpit: {
    mission: "precision", aircraft: "merlin", camera: "cockpit",
    flight: { x: -500, y: 45, z: 130, heading: 88, pitch: -0.06, roll: 0.04, speed: 45, throttle: 0.5 },
    ringsHit: 5, message: "Precision Landing — final approach, Runway 27",
  },
  slalom: {
    mission: "slalom", aircraft: "merlin", camera: "chase",
    flight: { x: 280, y: 55, z: -390, heading: 90, pitch: 0.0, roll: 0, speed: 58, throttle: 0.8 },
    ringsHit: 3, message: "Canyon Slalom — gate 4 of 12, stay low",
  },
  rescue: {
    mission: "rescue", aircraft: "albatross", camera: "chase",
    flight: { x: 620, y: 25, z: 640, heading: 20, pitch: 0.08, roll: 0, speed: 30, throttle: 0.6 },
    ringsHit: 4, message: "Island Rescue — hiker aboard, hospital pad next",
  },
};

// Apply a pose to the live game object (built by main.js). Returns false
// for an unknown shot name so the caller can fall back to the menu.
export function applyShot(game, name) {
  const shot = SHOTS[name];
  if (!shot) return false;
  game.selectAircraft(shot.aircraft);
  game.selectMission(shot.mission);
  const f = game.flight;
  Object.assign(f, shot.flight);
  f.airborne = shot.flight.speed > 5;
  f.fuel = game.spec.fuel * 0.82;
  game.mission.ringsHit = shot.ringsHit;
  game.mission.nextRing = shot.ringsHit;
  for (let i = 0; i < shot.ringsHit; i++) game.mission.rings[i].passed = true;
  if (name === "rescue") {
    game.mission.phase = "deliver";
    game.mission.passenger = true;
  }
  game.mission.message = shot.message;
  game.mission.messageTimer = 30;
  game.setCamera(shot.camera);
  game.state = "shot";
  return true;
}
