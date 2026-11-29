// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, help,
// fight, paused and match end.
//
// ?seed=N fixes the random embers and effects. ?shot=title|fight|special|ko
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BLOCK, EVENT_FIGHT, EVENT_HIT, EVENT_KO, EVENT_MATCH_END, EVENT_SPECIAL } from './world.js';
import { ACTION_CONFIRM, ACTION_HELP, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { SCREEN_FIGHT, SCREEN_HELP, SCREEN_MATCH_END, SCREEN_PAUSED, SCREEN_TITLE, TITLE_BUTTONS, createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 2.0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      status.textContent = `shot ${name} ready`;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  /** Convert a pointer press in CSS pixels to logical playfield coordinates. */
  function toLogical(pointer) {
    const ratio = window.devicePixelRatio || 1;
    const view = renderer.view;
    return {
      x: (pointer.x * ratio - view.x) / view.scale,
      y: (pointer.y * ratio - view.y) / view.scale,
    };
  }

  function inside(pointer, rect) {
    if (!pointer) return false;
    const p = toLogical(pointer);
    return p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
  }

  function startMatch() {
    world.resetMatch();
    screen = SCREEN_FIGHT;
    announce('Round 1. KALA versus RIMBA. Fight!');
  }

  function handleActions() {
    const actions = input.takeActions();
    const pointer = input.takePointer();
    if (actions) audio.unlock();
    if (screen === SCREEN_TITLE) {
      if (pointer && inside(pointer, TITLE_BUTTONS.start)) startMatch();
      else if (pointer && inside(pointer, TITLE_BUTTONS.help)) screen = SCREEN_HELP;
      else if (actions & ACTION_HELP) screen = SCREEN_HELP;
      else if (actions & ACTION_CONFIRM) startMatch();
    } else if (screen === SCREEN_HELP) {
      if (actions & (ACTION_CONFIRM | ACTION_HELP) || pointer) screen = SCREEN_TITLE;
    } else if (screen === SCREEN_FIGHT) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_FIGHT;
        announce('Playing.');
      }
    } else if (screen === SCREEN_MATCH_END) {
      if (pointer && inside(pointer, TITLE_BUTTONS.rematch)) startMatch();
      else if (actions & ACTION_CONFIRM) startMatch();
    }
  }

  function step() {
    const events = world.step(STEP, input.input1(), input.input2());
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_BLOCK) audio.block();
    if (events & EVENT_SPECIAL) audio.special();
    if (events & EVENT_KO) {
      audio.ko();
      const winner = world.state.fighters[world.state.roundWinner];
      announce(`${winner.name} wins round ${world.state.round} by K.O.!`);
    }
    if (events & EVENT_MATCH_END) {
      const winner = world.state.fighters[world.state.winner];
      announce(`${winner.name} wins the match!`);
    }
    // The bell rings when the intro switches to "FIGHT!", 0.6 s before the
    // fighters can move — the world fires EVENT_FIGHT exactly once a round.
    if (events & EVENT_FIGHT) audio.bell();
    if (world.state.phase === 'matchEnd' && screen === SCREEN_FIGHT) {
      screen = SCREEN_MATCH_END;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_FIGHT) {
      while (accumulator >= STEP && screen === SCREEN_FIGHT) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, now / 1000);
  }

  // Leaving the tab pauses a running fight rather than letting the timer run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_FIGHT) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Duel. Two-player fighting game. Press Enter or click Start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
