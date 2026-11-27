// Tidewind Rescue — camera.js
// Three cameras that never fight the pilot: a chase cam that trails the
// plane with lag and shake, a cockpit cam with a lit panel in frame, and a
// nose cam for landing. snap() puts the chase cam exactly where it belongs
// (used by the screenshot poses).
import * as THREE from "three";
import { VIEW } from "./config.js";
import { damp } from "./random.js";

export function createCameraRig(camera) {
  return {
    camera,
    mode: "chase", // chase | cockpit | nose
    shake: 0,
    snapNext: false,
  };
}

export function cycleCamera(rig) {
  rig.mode = rig.mode === "chase" ? "cockpit" : rig.mode === "cockpit" ? "nose" : "chase";
  rig.snapNext = true;
  return rig.mode;
}

export function updateCamera(rig, plane, flight, dt, time) {
  const cam = rig.camera;
  const hRad = (flight.heading * Math.PI) / 180;
  const fwd = new THREE.Vector3(Math.sin(hRad), 0, -Math.cos(hRad));
  const up = new THREE.Vector3(0, 1, 0);
  // Banking tilts the camera's up vector a little — the horizon rolls
  // with the plane, which sells the turn without disorienting the pilot.
  const bankUp = up.clone().applyAxisAngle(fwd, flight.roll * 0.35);
  const planePos = new THREE.Vector3(flight.x, flight.y, flight.z);

  if (rig.mode === "cockpit") {
    const eye = new THREE.Vector3(VIEW.cockpitEye.x, VIEW.cockpitEye.y, VIEW.cockpitEye.z);
    // Same sign as the plane's own rotation.y (-hRad): +hRad put the eye
    // 2.6 m in FRONT of the nose (past the bow) instead of in the cockpit,
    // so the panel sat behind the camera and the shot showed only the bow.
    eye.applyAxisAngle(up, -hRad);
    eye.applyAxisAngle(new THREE.Vector3(Math.cos(hRad), 0, Math.sin(hRad)), flight.pitch);
    const pos = planePos.clone().add(eye);
    cam.position.copy(pos);
    const look = planePos.clone().add(fwd.clone().multiplyScalar(60));
    look.y += Math.sin(flight.pitch) * 40;
    cam.up.copy(bankUp);
    cam.lookAt(look);
  } else if (rig.mode === "nose") {
    const pos = planePos.clone().add(fwd.clone().multiplyScalar(7));
    pos.y += 1.2;
    cam.position.copy(pos);
    const look = planePos.clone().add(fwd.clone().multiplyScalar(80));
    look.y -= 6;
    cam.up.copy(bankUp);
    cam.lookAt(look);
  } else {
    // Chase: behind and above, eased toward its target so it never snaps.
    const back = fwd.clone().multiplyScalar(-VIEW.chaseDistance);
    const target = planePos.clone().add(back);
    target.y += VIEW.chaseHeight - Math.sin(flight.pitch) * 4;
    if (rig.snapNext) {
      cam.position.copy(target);
      rig.snapNext = false;
    } else {
      cam.position.x = damp(cam.position.x, target.x, 5, dt);
      cam.position.y = damp(cam.position.y, target.y, 5, dt);
      cam.position.z = damp(cam.position.z, target.z, 5, dt);
    }
    const look = planePos.clone().add(fwd.clone().multiplyScalar(14));
    look.y += 1;
    cam.up.copy(bankUp);
    cam.lookAt(look);
  }

  // Speed + stall shake: a little at speed, a lot when stalling.
  const speedShake = Math.max(0, flight.speed - 55) * 0.004;
  const stallShake = flight.stallWarn ? 0.35 : 0;
  const amp = speedShake + stallShake;
  if (amp > 0.001) {
    cam.position.x += (Math.random() - 0.5) * amp;
    cam.position.y += (Math.random() - 0.5) * amp;
    cam.position.z += (Math.random() - 0.5) * amp;
  }
  cam.fov = VIEW.fov + Math.max(0, flight.speed - 45) * 0.12;
  cam.updateProjectionMatrix();
}
