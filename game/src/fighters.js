// One fighter's state and its move data. The world owns the rules; this file
// owns what a fighter is: its kind, its stats, and the move it is doing.
import { FIELD, FIGHTERS, METER_MAX, MOVES } from './config.js';

export const ST_IDLE = 'idle';
export const ST_WALK = 'walk';
export const ST_JUMP = 'jump';
export const ST_CROUCH = 'crouch';
export const ST_BLOCK = 'block';
export const ST_ATTACK = 'attack';
export const ST_HIT = 'hit';
export const ST_BLOCKSTUN = 'blockstun';
export const ST_KO = 'ko';

/** The move data for `kind`'s `name`, with the fighter's own multipliers applied. */
export function moveData(kind, name) {
  const base = MOVES[name];
  const tweak = FIGHTERS[kind][name];
  return {
    startup: tweak.startup ?? base.startup,
    active: base.active,
    recovery: tweak.recovery ?? base.recovery,
    damage: tweak.damage ?? base.damage,
    reach: tweak.reach ?? base.reach,
    hitstop: base.hitstop,
    knockback: base.knockback,
    meterGain: base.meterGain,
  };
}

/** A fresh fighter standing at `x`, facing `facing` (1 = right, -1 = left). */
export function createFighter(kind, x, facing) {
  const def = FIGHTERS[kind];
  return {
    kind,
    name: def.name,
    title: def.title,
    x,
    y: FIELD.groundY,
    vx: 0,
    vy: 0,
    facing,
    width: def.width,
    height: def.height,
    walkSpeed: def.walkSpeed,
    jumpSpeed: def.jumpSpeed,
    colours: def.colours,
    health: 100,
    meter: 0,
    roundsWon: 0,
    state: ST_IDLE,
    stateTime: 0,
    attack: null,
    attackHit: false,
    blocking: false,
    onGround: true,
    animTime: 0,
    koTime: 0,
    // Seconds of red damage flash left; the world sets it on a hit, the
    // renderer draws it, step() decays it. 0 means no flash.
    flashTime: 0,
  };
}

/** Start `fighter`'s `name` attack; returns false when it cannot attack now. */
export function startAttack(fighter, name) {
  if (fighter.state === ST_KO) return false;
  if (fighter.state === ST_ATTACK || fighter.state === ST_HIT || fighter.state === ST_BLOCKSTUN) return false;
  if (name === 'special' && fighter.meter < 50) return false;
  if (name === 'special') fighter.meter -= 50;
  fighter.attack = name;
  fighter.attackHit = false;
  fighter.state = ST_ATTACK;
  fighter.stateTime = 0;
  fighter.vx = 0;
  return true;
}

/** The attack's current phase: 'startup' | 'active' | 'recovery' | null. */
export function attackPhase(fighter) {
  if (fighter.state !== ST_ATTACK || !fighter.attack) return null;
  const move = moveData(fighter.kind, fighter.attack);
  const frame = Math.floor(fighter.stateTime * 60);
  if (frame < move.startup) return 'startup';
  if (frame < move.startup + move.active) return 'active';
  return 'recovery';
}

/** Is the attack in an active frame and has it not hit yet this swing? */
export function attackCanHit(fighter) {
  return attackPhase(fighter) === 'active' && !fighter.attackHit;
}

/** Add meter, capped at the maximum. */
export function addMeter(fighter, amount) {
  fighter.meter = Math.min(METER_MAX, fighter.meter + amount);
}
