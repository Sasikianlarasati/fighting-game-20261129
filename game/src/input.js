// Keyboard and pointer input for two players on one keyboard, plus the mouse.
// Held keys give each fighter a steering input; attack keys are edge-triggered
// by the world (it compares each step with the previous one), so a press
// between two frames is never lost. One-shot presses (confirm, pause, help)
// are queued as bit flags and taken once by the loop.
//
// P1 — A/D move, W jump, S block, F punch, G kick, H special.
// P2 — Left/Right move, Up jump, Down block, Numpad1 punch, Numpad2 kick,
//      Numpad3 special. Mouse: click the title-screen buttons and Rematch.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_HELP = 4;

const P1_KEYS = {
  left: new Set(['KeyA']),
  right: new Set(['KeyD']),
  jump: new Set(['KeyW']),
  block: new Set(['KeyS']),
  punch: new Set(['KeyF']),
  kick: new Set(['KeyG']),
  special: new Set(['KeyH']),
};
const P2_KEYS = {
  left: new Set(['ArrowLeft']),
  right: new Set(['ArrowRight']),
  jump: new Set(['ArrowUp']),
  block: new Set(['ArrowDown']),
  punch: new Set(['Numpad1']),
  kick: new Set(['Numpad2']),
  special: new Set(['Numpad3']),
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const HELP = new Set(['KeyH']);

function blankHeld() {
  return { left: false, right: false, jump: false, block: false, punch: false, kick: false, special: false };
}

export function createInput(target) {
  const held1 = blankHeld();
  const held2 = blankHeld();
  let actions = 0;
  let lastPointer = null;

  function setHeld(held, map, code, value) {
    for (const [name, codes] of Object.entries(map)) {
      if (codes.has(code)) held[name] = value;
    }
  }

  window.addEventListener('keydown', (event) => {
    setHeld(held1, P1_KEYS, event.code, true);
    setHeld(held2, P2_KEYS, event.code, true);
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (HELP.has(event.code) && !event.repeat) {
      // H is also P1's special; it only counts as Help on the title screen,
      // and the loop only reads ACTION_HELP there.
      actions |= ACTION_HELP;
    } else {
      const known = [...Object.values(P1_KEYS), ...Object.values(P2_KEYS)]
        .some((codes) => codes.has(event.code));
      if (!known) return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    setHeld(held1, P1_KEYS, event.code, false);
    setHeld(held2, P2_KEYS, event.code, false);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    Object.assign(held1, blankHeld());
    Object.assign(held2, blankHeld());
  });
  target.addEventListener('pointerdown', (event) => {
    lastPointer = { x: event.clientX, y: event.clientY };
    actions |= ACTION_CONFIRM;
  });

  return {
    /** This step's held keys for player 1. */
    input1() {
      return { ...held1 };
    },
    /** This step's held keys for player 2. */
    input2() {
      return { ...held2 };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Where the last pointer press landed, in CSS pixels; null after it is taken. */
    takePointer() {
      const taken = lastPointer;
      lastPointer = null;
      return taken;
    },
  };
}
