// Ember Duel — every tuning number, colour and move in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A round lasts 60 seconds; the first fighter to win 2 rounds takes the match. */
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;

/** How much meter a special costs, and how much meter hits build. */
export const METER_MAX = 100;
export const SPECIAL_COST = 50;

/**
 * One move: frames of startup (before it can hit), active frames, recovery
 * frames, damage, reach in pixels past the fighter's front, and how many
 * frames the whole fight freezes when it lands (hitstop).
 */
export const MOVES = {
  punch: { startup: 4, active: 3, recovery: 8, damage: 5, reach: 62, hitstop: 4, knockback: 90, meterGain: 8 },
  kick: { startup: 8, active: 4, recovery: 14, damage: 9, reach: 92, hitstop: 6, knockback: 170, meterGain: 12 },
  special: { startup: 12, active: 5, recovery: 20, damage: 16, reach: 128, hitstop: 9, knockback: 320, meterGain: 0 },
};

/**
 * The two fighters. KALA is the heavy ember knight: slow, long sword reach,
 * harder hits. RIMBA is the quick storm ranger: fast, short reach, lighter
 * hits but quicker recovery. The numbers below are multipliers on MOVES.
 */
export const FIGHTERS = {
  kala: {
    name: 'KALA',
    title: 'Ember Knight',
    walkSpeed: 230,
    jumpSpeed: 820,
    width: 64,
    height: 150,
    punch: { damage: 6, reach: 78, startup: 5, recovery: 10 },
    kick: { damage: 11, reach: 112, startup: 10, recovery: 16 },
    special: { damage: 19, reach: 150, startup: 14, recovery: 24 },
    colours: { armour: '#c33d21', trim: '#ff9a3c', cloth: '#7a1f10', skin: '#e8b48a', steel: '#d8d8e0' },
  },
  rimba: {
    name: 'RIMBA',
    title: 'Storm Ranger',
    walkSpeed: 320,
    jumpSpeed: 900,
    width: 56,
    height: 138,
    punch: { damage: 4, reach: 56, startup: 3, recovery: 6 },
    kick: { damage: 7, reach: 84, startup: 6, recovery: 11 },
    special: { damage: 13, reach: 118, startup: 10, recovery: 17 },
    colours: { armour: '#0f7a6d', trim: '#7fe0c3', cloth: '#0a4a3f', skin: '#d9a06b', steel: '#bfe8d8' },
  },
};

export const PALETTE = {
  backdrop: '#0d0a14',
  skyTop: '#2b1a3d',
  skyMid: '#7a2e2e',
  skyLow: '#e07840',
  sun: '#ffd9a0',
  mountainFar: '#4a2a4d',
  mountainNear: '#33203a',
  temple: '#241626',
  templeTrim: '#ffb347',
  ground: '#3a2a20',
  groundTop: '#6b4a2f',
  torch: '#ff9a3c',
  text: '#f5ead9',
  muted: '#c9b8a3',
  panel: '#1c1420',
  panelEdge: '#ffb347',
  p1: '#ff5a2a',
  p2: '#2ad4b8',
  health: '#ffd23c',
  healthBack: '#3a1420',
  healthChip: '#ff5a5a',
  meter: '#4fc3f7',
  ko: '#ff3b30',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
