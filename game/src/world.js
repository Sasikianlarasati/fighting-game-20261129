// The fight's rules and state, with no drawing and no browser in it: two
// fighters, their physics, hitboxes, health, meter, timer, rounds, hitstop
// and the KO slow-mo. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react (sounds, announcements)
// without the world knowing about screens or sound.
import { COMEBACK_DEFICIT, COMEBACK_METER_MULT, COMEBACK_TAKEN_GAIN, FIELD, FLASH_TIME, INTRO_ROUND_TIME, INTRO_TIME, ROUNDS_TO_WIN, ROUND_TIME, SHAKE, STEP } from './config.js';
import {
  ST_ATTACK, ST_BLOCK, ST_BLOCKSTUN, ST_HIT, ST_IDLE, ST_JUMP,
  ST_KO, ST_WALK, addMeter, attackCanHit, createFighter,
  moveData, startAttack,
} from './fighters.js';

export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_KO = 4;
export const EVENT_ROUND_END = 8;
export const EVENT_MATCH_END = 16;
export const EVENT_SPECIAL = 32;
export const EVENT_FIGHT = 64;

const GRAVITY = 2400;
const HITSTUN = { punch: 0.32, kick: 0.45, special: 0.6 };
const BLOCKSTUN = 0.28;
const SHAKE_TIME = 0.3;
const ROUND_END_TIME = 2.4;
const SLOWMO_TIME = 1.1;

/** An empty held-keys input: every field false until a key is held or pressed. */
export function blankInput() {
  return { left: false, right: false, jump: false, block: false, punch: false, kick: false, special: false };
}

export function createWorld(random) {
  const fighters = [createFighter('kala', 420, 1), createFighter('rimba', 860, -1)];
  const state = {
    fighters,
    phase: 'intro',
    phaseTime: 0,
    round: 1,
    timer: ROUND_TIME,
    hitstop: 0,
    slowmo: 0,
    winner: null,
    matchWinner: null,
    roundWinner: null,
    effects: [],
    elapsed: 0,
    // Screen shake: `shake` is the peak pixel offset, `shakeTime` how long
    // of the SHAKE_TIME decay is left. Both are set by applyHit and decay
    // in step(), so the renderer can derive the offset from state alone.
    shake: 0,
    shakeTime: 0,
    // True once the intro has crossed into its "FIGHT!" stage this round,
    // so EVENT_FIGHT fires exactly once per round.
    fightAnnounced: false,
  };
  const prev = [blankInput(), blankInput()];

  function resetRound() {
    const [a, b] = fighters;
    const freshA = createFighter('kala', 420, 1);
    const freshB = createFighter('rimba', 860, -1);
    freshA.roundsWon = a.roundsWon;
    freshB.roundsWon = b.roundsWon;
    fighters[0] = freshA;
    fighters[1] = freshB;
    state.fighters = fighters;
    state.timer = ROUND_TIME;
    state.hitstop = 0;
    state.slowmo = 0;
    state.roundWinner = null;
    state.effects.length = 0;
    state.shake = 0;
    state.shakeTime = 0;
    state.fightAnnounced = false;
    state.phase = 'intro';
    state.phaseTime = 0;
    prev[0] = blankInput();
    prev[1] = blankInput();
  }

  function resetMatch() {
    fighters[0] = createFighter('kala', 420, 1);
    fighters[1] = createFighter('rimba', 860, -1);
    state.fighters = fighters;
    state.round = 1;
    state.timer = ROUND_TIME;
    state.hitstop = 0;
    state.slowmo = 0;
    state.winner = null;
    state.matchWinner = null;
    state.roundWinner = null;
    state.effects.length = 0;
    state.shake = 0;
    state.shakeTime = 0;
    state.fightAnnounced = false;
    state.phase = 'intro';
    state.phaseTime = 0;
  }

  /** A hit spark / block spark / special burst that the renderer draws. */
  function addEffect(kind, x, y) {
    if (state.effects.length > 24) state.effects.shift();
    state.effects.push({ kind, x, y, life: 0.35, max: 0.35, seed: random() });
  }

  function faceEachOther() {
    const [a, b] = fighters;
    if (a.state !== ST_ATTACK && a.state !== ST_HIT && a.state !== ST_BLOCKSTUN && a.state !== ST_KO) {
      a.facing = b.x >= a.x ? 1 : -1;
    }
    if (b.state !== ST_ATTACK && b.state !== ST_HIT && b.state !== ST_BLOCKSTUN && b.state !== ST_KO) {
      b.facing = a.x >= b.x ? 1 : -1;
    }
  }

  /** Start (or strengthen) a screen shake of `pixels` peak offset. */
  function addShake(pixels) {
    const current = state.shakeTime > 0 ? state.shake * (state.shakeTime / SHAKE_TIME) : 0;
    if (pixels >= current) {
      state.shake = pixels;
      state.shakeTime = SHAKE_TIME;
    }
  }

  function applyHit(attacker, defender, move, name) {
    const blocked = defender.state === ST_BLOCK && defender.onGround
      && Math.sign(defender.facing) === -Math.sign(attacker.facing);
    const midX = (attacker.x + defender.x) / 2;
    const midY = defender.y - defender.height * 0.6;
    // Comeback check uses the health before this hit lands.
    const attackerBehind = attacker.health < defender.health;
    if (blocked) {
      defender.health = Math.max(1, defender.health - 1);
      defender.state = ST_BLOCKSTUN;
      defender.stateTime = 0;
      defender.vx = attacker.facing * 60;
      addMeter(defender, 4);
      addShake(SHAKE.block);
      addEffect('block', midX, midY);
      return EVENT_BLOCK;
    }
    defender.health = Math.max(0, defender.health - move.damage);
    defender.state = ST_HIT;
    defender.stateTime = 0;
    defender.stunTime = HITSTUN[name];
    defender.vx = attacker.facing * move.knockback;
    defender.vy = name === 'special' ? -160 : 0;
    if (name === 'special') defender.onGround = false;
    // The hurt fighter flashes red for the renderer to draw.
    defender.flashTime = name === 'special' ? FLASH_TIME.special : FLASH_TIME.hit;
    addShake(SHAKE[name]);
    // Comeback: hits landed while behind build meter faster, and taking a
    // hit while behind by COMEBACK_DEFICIT or more banks meter too — a
    // losing round can still turn. (Gated on the deficit, so an even fight
    // pays the normal meter only.)
    const gain = attackerBehind ? Math.ceil(move.meterGain * COMEBACK_METER_MULT) : move.meterGain;
    addMeter(attacker, gain);
    if (attacker.health - defender.health >= COMEBACK_DEFICIT) addMeter(defender, COMEBACK_TAKEN_GAIN);
    addEffect(name === 'special' ? 'special' : 'hit', midX, midY);
    return EVENT_HIT | (name === 'special' ? EVENT_SPECIAL : 0);
  }

  function tryAttack(attacker, defender, name) {
    if (!attackCanHit(attacker)) return 0;
    const move = moveData(attacker.kind, name);
    const reach = move.reach + defender.width / 2;
    const dx = (defender.x - attacker.x) * attacker.facing;
    const dy = Math.abs(defender.y - attacker.y);
    if (dx < -20 || dx > reach || dy > 110) return 0;
    attacker.attackHit = true;
    state.hitstop = move.hitstop / 60;
    return applyHit(attacker, defender, move, name);
  }

  function stepFighter(fighter, input, previous) {
    fighter.stateTime += STEP;
    fighter.animTime += STEP;
    const busy = fighter.state === ST_ATTACK || fighter.state === ST_HIT
      || fighter.state === ST_BLOCKSTUN || fighter.state === ST_KO;
    const pressed = {
      punch: input.punch && !previous.punch,
      kick: input.kick && !previous.kick,
      special: input.special && !previous.special,
      jump: input.jump && !previous.jump,
    };

    if (fighter.state === ST_ATTACK) {
      const move = moveData(fighter.kind, fighter.attack);
      const total = (move.startup + move.active + move.recovery) / 60;
      if (fighter.stateTime >= total) {
        fighter.state = ST_IDLE;
        fighter.stateTime = 0;
        fighter.attack = null;
      }
    } else if (fighter.state === ST_HIT) {
      if (fighter.stateTime >= (fighter.stunTime ?? 0.35) && fighter.onGround) {
        fighter.state = ST_IDLE;
        fighter.stateTime = 0;
      }
    } else if (fighter.state === ST_BLOCKSTUN) {
      if (fighter.stateTime >= BLOCKSTUN) {
        fighter.state = ST_IDLE;
        fighter.stateTime = 0;
      }
    }

    if (!busy) {
      if (pressed.punch) startAttack(fighter, 'punch');
      else if (pressed.kick) startAttack(fighter, 'kick');
      else if (pressed.special) startAttack(fighter, 'special');
    }

    if (fighter.state === ST_ATTACK || fighter.state === ST_HIT || fighter.state === ST_BLOCKSTUN || fighter.state === ST_KO) {
      // No steering while attacking, stunned or down.
    } else if (input.block && fighter.onGround) {
      fighter.state = ST_BLOCK;
      fighter.vx = 0;
    } else if (!fighter.onGround) {
      fighter.state = ST_JUMP;
    } else if (input.left || input.right) {
      fighter.state = ST_WALK;
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      fighter.vx = dir * fighter.walkSpeed;
    } else {
      fighter.state = ST_IDLE;
      fighter.vx = 0;
    }

    if (pressed.jump && fighter.onGround && fighter.state !== ST_ATTACK && fighter.state !== ST_KO) {
      fighter.vy = -fighter.jumpSpeed;
      fighter.onGround = false;
      fighter.state = ST_JUMP;
    }

    fighter.vy += GRAVITY * STEP;
    fighter.x += fighter.vx * STEP;
    fighter.y += fighter.vy * STEP;
    if (fighter.y >= FIELD.groundY) {
      fighter.y = FIELD.groundY;
      fighter.vy = 0;
      fighter.onGround = true;
    }
    const half = fighter.width / 2;
    fighter.x = Math.min(FIELD.width - 40 - half, Math.max(40 + half, fighter.x));
    // Fighters cannot pass through each other.
    return fighter;
  }

  function separate() {
    const [a, b] = fighters;
    const minGap = (a.width + b.width) / 2 - 6;
    const gap = b.x - a.x;
    if (Math.abs(gap) < minGap && a.onGround && b.onGround) {
      const push = (minGap - Math.abs(gap)) / 2;
      const dir = gap >= 0 ? 1 : -1;
      a.x -= dir * push;
      b.x += dir * push;
    }
  }

  function endRound(winnerIndex) {
    state.phase = 'roundEnd';
    state.phaseTime = 0;
    state.roundWinner = winnerIndex;
    if (winnerIndex !== null) {
      fighters[winnerIndex].roundsWon += 1;
      if (fighters[winnerIndex].roundsWon >= ROUNDS_TO_WIN) {
        state.matchWinner = winnerIndex;
      }
    }
    return EVENT_ROUND_END;
  }

  function step(dt, input1, input2) {
    let events = 0;
    state.elapsed += dt;
    for (const effect of state.effects) effect.life -= dt;
    state.effects = state.effects.filter((effect) => effect.life > 0);
    if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
    // Damage flash decays here, not in stepFighter, so it also fades during
    // the round-end slow-mo after a K.O. instead of freezing on the body.
    for (const fighter of fighters) {
      if (fighter.flashTime > 0) fighter.flashTime = Math.max(0, fighter.flashTime - dt);
    }

    if (state.phase === 'intro') {
      state.phaseTime += dt;
      // The staged intro crosses into "FIGHT!" once — the bell rings here,
      // not when the fight phase starts, and inputs stay frozen until then.
      if (!state.fightAnnounced && state.phaseTime >= INTRO_ROUND_TIME) {
        state.fightAnnounced = true;
        events |= EVENT_FIGHT;
      }
      if (state.phaseTime >= INTRO_TIME) {
        state.phase = 'fight';
        state.phaseTime = 0;
      }
      return events;
    }
    if (state.phase === 'roundEnd') {
      state.phaseTime += dt;
      if (state.slowmo > 0) state.slowmo -= dt;
      if (state.phaseTime >= ROUND_END_TIME) {
        if (state.matchWinner !== null) {
          state.phase = 'matchEnd';
          state.phaseTime = 0;
          state.winner = state.matchWinner;
          return EVENT_MATCH_END;
        }
        state.round += 1;
        resetRound();
      }
      return 0;
    }
    if (state.phase === 'matchEnd') return 0;

    // Fight phase.
    if (state.hitstop > 0) {
      state.hitstop -= dt;
      return 0;
    }
    const scale = state.slowmo > 0 ? 0.25 : 1;
    if (state.slowmo > 0) state.slowmo -= dt;
    const scaled = dt * scale;

    state.timer -= scaled;
    faceEachOther();
    stepFighter(fighters[0], input1, prev[0]);
    stepFighter(fighters[1], input2, prev[1]);
    prev[0] = { ...input1 };
    prev[1] = { ...input2 };
    separate();

    events |= tryAttack(fighters[0], fighters[1], fighters[0].attack);
    events |= tryAttack(fighters[1], fighters[0], fighters[1].attack);

    const [a, b] = fighters;
    if (a.health <= 0 || b.health <= 0) {
      const loser = a.health <= 0 ? a : b;
      const winnerIndex = a.health <= 0 ? 1 : 0;
      loser.state = ST_KO;
      loser.stateTime = 0;
      loser.koTime = 0;
      state.slowmo = SLOWMO_TIME;
      events |= EVENT_KO;
      events |= endRound(winnerIndex);
      return events;
    }
    if (state.timer <= 0) {
      state.timer = 0;
      if (a.health === b.health) {
        events |= endRound(null);
      } else {
        const winnerIndex = a.health > b.health ? 0 : 1;
        fighters[1 - winnerIndex].state = ST_KO;
        fighters[1 - winnerIndex].stateTime = 0;
        events |= endRound(winnerIndex);
      }
      return events;
    }
    return events;
  }

  resetMatch();
  return { state, step, resetMatch, resetRound, blankInput };
}
