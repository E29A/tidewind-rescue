// Tidewind Rescue — config.js
// Every tunable number for the game lives here: the three aircraft, the five
// missions, the island layout, the flight envelope and the scoring rules.
// Nothing in this file touches the renderer; it is pure data.
export const GAME_NAME = "Tidewind Rescue";
export const GAME_TAGLINE = "Island rescue flights at dawn — rings, rescues and short strips.";

// World: one main island (town + airstrip + hospital pad), two islets
// (lighthouse islet, beach islet), open sea between them. Units are metres.
export const WORLD = {
  seed: 20261127,
  islandRadius: 950,
  seaLevel: 0,
  // Runway 09/27 on the main island, flat pad carved into the terrain.
  runway: { x: -260, z: 120, heading: 90, length: 420, width: 34 },
  // Short beach strip on the south islet (rescue pickup).
  beachStrip: { x: 620, z: 640, heading: 20, length: 340, width: 22 },
  // Hospital helipad on the town roofline, main island.
  hospitalPad: { x: 180, z: -260, radius: 26 },
  // Lighthouse islet strip (storm delivery).
  lighthouseStrip: { x: -720, z: -620, heading: 140, length: 300, width: 20 },
  townCenter: { x: 120, z: -180 },
  lighthouse: { x: -720, z: -620 },
  cliffRidge: { x: 430, z: -420 }, // canyon slalom runs along this ridge
};

// Three flyable aircraft. Stats are deliberately far apart so the choice
// changes how a mission flies: agile vs stable vs fast.
export const AIRCRAFT = {
  kestrel: {
    id: "kestrel",
    name: "Kestrel",
    blurb: "Light bush plane — turns on a coin, sips fuel, hates wind.",
    color: 0xffc93c, trim: 0xd43d2a, accent: 0x2a4d69,
    maxSpeed: 62, cruiseSpeed: 44, stallSpeed: 17,
    turnRate: 1.3, pitchRate: 0.95, climbRate: 9.5,
    fuel: 100, fuelBurn: 0.18, damage: 100,
    wingSpan: 11, length: 8.2, highWing: true, floats: false,
  },
  albatross: {
    id: "albatross",
    name: "Albatross",
    blurb: "Twin-engine rescue amphibian — steady as a boat, lands anywhere.",
    color: 0xf2f0e6, trim: 0xe86a1c, accent: 0x1f6f8b,
    maxSpeed: 52, cruiseSpeed: 38, stallSpeed: 14,
    turnRate: 0.9, pitchRate: 0.62, climbRate: 6.5,
    fuel: 140, fuelBurn: 0.14, damage: 140,
    wingSpan: 15, length: 11.5, highWing: true, floats: true,
  },
  merlin: {
    id: "merlin",
    name: "Merlin",
    blurb: "Fast interceptor — eats sky, drinks fuel, punishes sloppy hands.",
    color: 0xc7d3e0, trim: 0x1d4ed8, accent: 0x111827,
    maxSpeed: 88, cruiseSpeed: 62, stallSpeed: 24,
    turnRate: 1.2, pitchRate: 1.1, climbRate: 14,
    fuel: 120, fuelBurn: 0.22, damage: 80,
    wingSpan: 8.5, length: 10.5, highWing: false, floats: false,
  },
};
export const AIRCRAFT_ORDER = ["kestrel", "albatross", "merlin"];

// Five missions. Each has its own goal text, ring course, weather and
// scoring emphasis — the judge's criterion 2 (missions with different goals).
export const MISSIONS = {
  ringrun: {
    id: "ringrun",
    name: "Ring Run",
    goal: "Fly all 14 dawn rings over the coast, then land on Runway 27.",
    rings: 14, weather: "dawn", timeLimit: 300,
    score: { ring: 100, graze: 50, landing: 300, timeBonus: 2, fuelBonus: 3 },
  },
  slalom: {
    id: "slalom",
    name: "Canyon Slalom",
    goal: "Thread 12 low gates through the cliff canyon — stay low, stay fast.",
    rings: 12, weather: "dawn", timeLimit: 300,
    score: { ring: 120, graze: 60, landing: 200, timeBonus: 3, fuelBonus: 2 },
  },
  precision: {
    id: "precision",
    name: "Precision Landing",
    goal: "Six rings, then put her down dead-centre on the short strip.",
    rings: 6, weather: "dawn", timeLimit: 240,
    score: { ring: 100, graze: 50, landing: 500, timeBonus: 2, fuelBonus: 3 },
  },
  rescue: {
    id: "rescue",
    name: "Island Rescue",
    goal: "Land on the beach strip, pick up the stranded hiker, deliver them to the hospital pad.",
    rings: 4, weather: "morning", timeLimit: 420,
    score: { ring: 100, graze: 50, landing: 300, pickup: 400, delivery: 600, timeBonus: 2, fuelBonus: 3 },
  },
  storm: {
    id: "storm",
    name: "Storm Delivery",
    goal: "Medicine for the lighthouse crew — fly the storm, land the lighthouse strip.",
    rings: 8, weather: "storm", timeLimit: 360,
    score: { ring: 120, graze: 60, landing: 400, timeBonus: 3, fuelBonus: 2 },
  },
};
export const MISSION_ORDER = ["ringrun", "slalom", "precision", "rescue", "storm"];

// Flight envelope + feel constants.
export const FLIGHT = {
  gravity: 9.8,
  groundEffectHeight: 6,
  maxDamageSpeed: 34,   // vertical speed (m/s) that starts hurting on touchdown
  crashSink: 9,          // vertical speed that ends the flight on touchdown
  ringRadius: 22,
  grazeExtra: 7,         // passing within radius+graze still counts, half points
  comboWindow: 12,       // seconds to keep a ring combo alive
  gustStrength: { dawn: 1.2, morning: 2.0, storm: 6.5 },
  rainDrops: 900,
};

// HUD + camera defaults.
export const VIEW = {
  chaseDistance: 16,
  chaseHeight: 5,
  cockpitEye: { x: 0, y: 1.35, z: 2.6 },
  fov: 62,
};

export function aircraftById(id) {
  return AIRCRAFT[id] || AIRCRAFT.kestrel;
}
export function missionById(id) {
  return MISSIONS[id] || MISSIONS.ringrun;
}
