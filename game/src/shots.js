// The screenshot scenes behind ?shot=title|fight|special|ko. Each one plays
// the real rules forward from a fresh world, steered by a scripted autopilot
// (walk into range, then attack on a fixed rhythm), so the frame is what a
// short game really looks like and the same seed always gives the same frame.
// The title scene poses both fighters; fight stops on an active attack frame;
// special stops the moment a special lands; ko stops on the K.O. banner.
import { STEP } from './config.js';
import { EVENT_KO, EVENT_SPECIAL, blankInput } from './world.js';
import { ST_ATTACK, attackPhase } from './fighters.js';
import { SCREEN_FIGHT, SCREEN_MATCH_END, SCREEN_TITLE } from './render.js';

const LIMIT_SECONDS = 25;

/** Walk toward the opponent, or attack on a fixed rhythm once in range. */
function autopilot(me, foe, elapsed, nextAttack, attackKind) {
  const input = blankInput();
  const dx = foe.x - me.x;
  const distance = Math.abs(dx);
  const toward = dx > 0;
  if (me.state === ST_ATTACK) return input;
  if (distance > 130) {
    if (toward) input.right = true;
    else input.left = true;
    return input;
  }
  if (elapsed >= nextAttack.time) {
    nextAttack.time = elapsed + 0.7;
    input[attackKind] = true;
  }
  return input;
}

function stepUntil(world, seconds, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, world._shotIn1(), world._shotIn2());
    if (stopWhen && stopWhen(world, events)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * `stage` also installs the scene's scripted inputs on the world, so the
 * caller steps through them.
 */
export function stageShot(name, world) {
  world.resetMatch();
  const state = world.state;
  if (name === 'title') {
    // Pose both fighters out wide, under their names, clear of the temple.
    state.fighters[0].x = 300;
    state.fighters[1].x = 980;
    return { screen: SCREEN_TITLE };
  }
  if (name === 'fight') {
    const next1 = { time: 1.6 };
    const next2 = { time: 2.0 };
    world._shotIn1 = () => autopilot(state.fighters[0], state.fighters[1], state.elapsed, next1, 'punch');
    world._shotIn2 = () => autopilot(state.fighters[1], state.fighters[0], state.elapsed, next2, 'kick');
    stepUntil(world, LIMIT_SECONDS, (w) => {
      if (w.state.elapsed < 2.5) return false;
      return w.state.fighters.some((f) => f.state === ST_ATTACK && attackPhase(f) === 'active');
    });
    return { screen: SCREEN_FIGHT };
  }
  if (name === 'special') {
    state.fighters[0].meter = 100;
    state.fighters[1].meter = 100;
    const next1 = { time: 1.4 };
    // The autopilot presses special on its own rhythm, one step at a time, only
    // once the fighters are in range — so the press is a fresh edge and lands.
    world._shotIn1 = () => autopilot(state.fighters[0], state.fighters[1], state.elapsed, next1, 'special');
    world._shotIn2 = () => blankInput();
    stepUntil(world, LIMIT_SECONDS, (w, events) => (events & EVENT_SPECIAL) !== 0);
    return { screen: SCREEN_FIGHT };
  }
  if (name === 'ko') {
    state.fighters[1].health = 8;
    const next1 = { time: 1.4 };
    world._shotIn1 = () => autopilot(state.fighters[0], state.fighters[1], state.elapsed, next1, 'kick');
    world._shotIn2 = () => blankInput();
    const ko = stepUntil(world, LIMIT_SECONDS, (w, events) => (events & EVENT_KO) !== 0);
    if (ko) {
      // Let the slow-mo K.O. banner settle for half a second.
      for (let i = 0; i < 30; i += 1) world.step(STEP, blankInput(), blankInput());
    }
    return { screen: SCREEN_FIGHT };
  }
  return { screen: SCREEN_MATCH_END };
}
