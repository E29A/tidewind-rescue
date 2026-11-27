// Tidewind Rescue — input.js
// Keyboard + mouse, the only controls the brief asks for. Arrows (or WASD
// for pitch/roll on the left hand) fly the plane, W/S or Up/Down throttle,
// C cycles cameras, P pauses, R restarts, M returns to the menu, 1-5 pick
// a mission from the menu. The mouse steers gently when held.
export function createInput() {
  const keys = new Set();
  const input = {
    keys,
    mouseX: 0, mouseY: 0, mouseDown: false,
    pitch: 0, roll: 0, throttleDelta: 0, brake: false,
    pressed: new Set(),
  };
  const codeOf = (e) => e.code;

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (!keys.has(e.code)) input.pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => keys.clear());
  window.addEventListener("mousemove", (e) => {
    input.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    input.mouseY = (e.clientY / window.innerHeight) * 2 - 1;
  });
  window.addEventListener("mousedown", () => { input.mouseDown = true; });
  window.addEventListener("mouseup", () => { input.mouseDown = false; });

  input.consume = (code) => {
    if (input.pressed.has(code)) { input.pressed.delete(code); return true; }
    return false;
  };

  // Read the live stick position each frame from keys + mouse.
  // Arrows fly (pitch/roll), W/S work the throttle, A/D help the roll,
  // mouse steers while held, Space brakes on the ground.
  input.poll = () => {
    let pitch = 0, roll = 0;
    if (keys.has("ArrowUp")) pitch -= 1;
    if (keys.has("ArrowDown")) pitch += 1;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) roll -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) roll += 1;
    if (input.mouseDown) {
      roll += input.mouseX * 0.9;
      pitch += input.mouseY * 0.7;
    }
    input.pitch = Math.max(-1, Math.min(1, pitch));
    input.roll = Math.max(-1, Math.min(1, roll));
    let td = 0;
    if (keys.has("KeyW") || keys.has("ShiftLeft") || keys.has("ShiftRight")) td += 1;
    if (keys.has("KeyS") || keys.has("KeyQ") || keys.has("ControlLeft")) td -= 1;
    input.throttleDelta = td;
    input.brake = keys.has("Space");
    return input;
  };
  return input;
}
