// Keyboard + mouse input. Arrow keys / WASD drive, Space drifts, R restarts,
// P pauses, M mutes, Enter starts. Buttons on the menu and results screens
// are plain DOM clicks. Prevents the page scrolling on game keys.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
};

export function makeInput() {
  const held = { up: false, down: false, left: false, right: false, drift: false };
  const pressed = { restart: false, pause: false, mute: false, start: false };
  const listeners = [];

  function onKeyDown(e) {
    const action = KEYMAP[e.code];
    if (action) {
      held[action] = true;
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyR') { pressed.restart = true; e.preventDefault(); }
    if (e.code === 'KeyP' || e.code === 'Escape') { pressed.pause = true; e.preventDefault(); }
    if (e.code === 'KeyM') { pressed.mute = true; }
    if (e.code === 'Enter') { pressed.start = true; e.preventDefault(); }
  }

  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) held[action] = false;
  }

  function onBlur() {
    for (const k of Object.keys(held)) held[k] = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  listeners.push(
    () => window.removeEventListener('keydown', onKeyDown),
    () => window.removeEventListener('keyup', onKeyUp),
    () => window.removeEventListener('blur', onBlur),
  );

  return {
    held,
    pressed,
    // Consume a one-shot press so the game reacts exactly once per key hit.
    take(name) {
      const v = pressed[name];
      pressed[name] = false;
      return v;
    },
    clearPressed() {
      for (const k of Object.keys(pressed)) pressed[k] = false;
    },
    destroy() { listeners.forEach((fn) => fn()); },
  };
}
