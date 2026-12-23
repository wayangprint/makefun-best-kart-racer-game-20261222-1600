// Keyboard + mouse input. Driving: arrows/WASD, Shift drift, Space item.
// Menus are clickable; buttons register their rects each frame in main.js.
export const keys = new Set();
export const mouse = { x: 0, y: 0, clicked: false, down: false };

export function initInput(canvas, onFirstGesture) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    onFirstGesture();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
    mouse.down = true;
    mouse.clicked = true;
    onFirstGesture();
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });
}

export function drivingInput() {
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    throttle: keys.has('ArrowUp') || keys.has('KeyW'),
    brake: keys.has('ArrowDown') || keys.has('KeyS'),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyJ'),
    item: keys.has('Space') || keys.has('KeyE') || keys.has('KeyK'),
  };
}

export function consumeClick() {
  const was = mouse.clicked;
  mouse.clicked = false;
  return was;
}

export function pressed(code) {
  if (keys.has(code)) { keys.delete(code); return true; }
  return false;
}
