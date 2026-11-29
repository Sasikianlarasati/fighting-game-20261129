// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. Both fighters are drawn in canvas code —
// no sprites, no images — with a distinct silhouette and palette each, and a
// pose for every state: idle, walk, jump, block, each attack, hit and KO.
import { COMEBACK_DEFICIT, FIELD, FLASH_TIME, FONT, INTRO_ROUND_TIME, PALETTE } from './config.js';
import { ST_ATTACK, ST_BLOCK, ST_BLOCKSTUN, ST_HIT, ST_JUMP, ST_KO, ST_WALK, attackPhase, moveData } from './fighters.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_HELP = 'help';
export const SCREEN_FIGHT = 'fight';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_MATCH_END = 'matchEnd';

/** Title-screen buttons, in logical coordinates, for the loop's click test. */
export const TITLE_BUTTONS = {
  start: { x: 490, y: 478, w: 300, h: 58 },
  help: { x: 540, y: 550, w: 200, h: 46 },
  rematch: { x: 490, y: 500, w: 300, h: 58 },
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const shownHealth = [100, 100];
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    ctx.font = fonts.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function drawStage(time) {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Low ember sun.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(640, 430, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 160, 0.25)';
    ctx.beginPath();
    ctx.arc(640, 430, 120, 0, Math.PI * 2);
    ctx.fill();
    // Mountain ridges.
    ctx.fillStyle = PALETTE.mountainFar;
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.lineTo(180, 380); ctx.lineTo(340, 500); ctx.lineTo(520, 360);
    ctx.lineTo(700, 500); ctx.lineTo(880, 390); ctx.lineTo(1060, 510);
    ctx.lineTo(1280, 400); ctx.lineTo(1280, 600); ctx.lineTo(0, 600);
    ctx.closePath(); ctx.fill();
    // Temple (candi) silhouette with a glowing doorway, off to the left so the
    // centre of the stage — where the fighters meet — stays clear.
    ctx.fillStyle = PALETTE.temple;
    ctx.fillRect(120, 300, 160, 300);
    ctx.beginPath();
    ctx.moveTo(100, 300); ctx.lineTo(200, 210); ctx.lineTo(300, 300);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2e1c30';
    ctx.fillRect(168, 420, 64, 180);
    ctx.fillStyle = 'rgba(255, 179, 71, 0.85)';
    ctx.fillRect(180, 440, 40, 160);
    ctx.fillStyle = PALETTE.templeTrim;
    ctx.fillRect(116, 296, 168, 8);
    // Torches with flickering flames.
    for (const tx of [60, 1160]) {
      ctx.fillStyle = '#4a2c14';
      ctx.fillRect(tx - 4, 520, 8, 80);
      const flick = Math.sin(time * 9 + tx) * 4;
      ctx.fillStyle = PALETTE.torch;
      ctx.beginPath();
      ctx.moveTo(tx, 486 + flick);
      ctx.quadraticCurveTo(tx + 14, 505, tx, 522);
      ctx.quadraticCurveTo(tx - 14, 505, tx, 486 + flick);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 154, 60, 0.18)';
      ctx.beginPath();
      ctx.arc(tx, 505, 42 + flick, 0, Math.PI * 2);
      ctx.fill();
    }
    // Ground.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 6);
    // Drifting embers.
    ctx.fillStyle = 'rgba(255, 170, 80, 0.7)';
    for (let i = 0; i < 24; i += 1) {
      const ex = (i * 173 + time * (12 + (i % 5) * 6)) % FIELD.width;
      const ey = FIELD.groundY - 40 - ((i * 97 + time * 30) % 480);
      ctx.fillRect(ex, ey, 3, 3);
    }
  }

  /** Draw one fighter at its position, facing right in local space. */
  function drawFighter(f) {
    const c = f.colours;
    const t = f.animTime;
    const isKala = f.kind === 'kala';
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(f.facing, 1);

    let lean = 0;
    let crouch = 0;
    let bob = Math.sin(t * 4) * 2;
    if (f.state === ST_KO) {
      // Lying flat on the ground, face up.
      ctx.rotate(-Math.PI / 2 * 0.96);
      ctx.translate(0, 8);
      bob = 0;
    } else if (f.state === ST_BLOCK || f.state === ST_BLOCKSTUN) {
      crouch = 26;
      lean = -0.12;
      bob = 0;
    } else if (f.state === ST_HIT) {
      lean = -0.35;
      bob = 0;
    } else if (f.state === ST_JUMP) {
      bob = 0;
    } else if (f.state === ST_WALK) {
      bob = Math.abs(Math.sin(t * 10)) * 3;
    }
    const hipY = -78 - bob + crouch * 0.5;
    const shoulderY = hipY - 52 + crouch * 0.4;
    const headY = shoulderY - 26;

    ctx.translate(lean * 30, 0);
    // Legs.
    const swing = f.state === ST_WALK ? Math.sin(t * 10) * 14 : 0;
    const legSpread = f.state === ST_KO ? 4 : 12;
    ctx.strokeStyle = c.cloth;
    ctx.lineWidth = isKala ? 13 : 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(-legSpread + swing, -2 - crouch * 0.4);
    ctx.moveTo(0, hipY);
    ctx.lineTo(legSpread - swing, -2 - crouch * 0.4);
    ctx.stroke();
    // Torso (armour).
    ctx.fillStyle = c.armour;
    roundRect(ctx, -22, shoulderY, 44, hipY - shoulderY + 6, 8);
    ctx.fill();
    ctx.fillStyle = c.trim;
    ctx.fillRect(-22, shoulderY + 14, 44, 4);
    // Head.
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(2, headY, 13, 0, Math.PI * 2);
    ctx.fill();
    if (isKala) {
      // Horned helmet.
      ctx.fillStyle = c.steel;
      ctx.beginPath();
      ctx.arc(2, headY - 2, 14, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-12, headY - 4, 28, 5);
      ctx.strokeStyle = c.steel;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-10, headY - 6); ctx.lineTo(-22, headY - 20);
      ctx.moveTo(14, headY - 6); ctx.lineTo(26, headY - 20);
      ctx.stroke();
    } else {
      // Hood.
      ctx.fillStyle = c.cloth;
      ctx.beginPath();
      ctx.arc(0, headY - 3, 15, Math.PI * 0.9, Math.PI * 2.05);
      ctx.fill();
      ctx.fillStyle = c.trim;
      ctx.fillRect(-13, headY - 2, 4, 12);
    }
    // Arms and weapon, by state.
    const armY = shoulderY + 12;
    ctx.strokeStyle = c.skin;
    ctx.lineWidth = 9;
    if (f.state === ST_ATTACK && f.attack) {
      const phase = attackPhase(f);
      const move = moveData(f.kind, f.attack);
      const extend = phase === 'active' ? 1 : phase === 'startup' ? 0.4 : 0.55;
      if (f.attack === 'punch') {
        ctx.beginPath();
        ctx.moveTo(0, armY); ctx.lineTo(22 + 34 * extend, armY + 2);
        ctx.stroke();
        ctx.fillStyle = c.armour;
        ctx.beginPath(); ctx.arc(26 + 34 * extend, armY + 2, 7, 0, Math.PI * 2); ctx.fill();
      } else if (f.attack === 'kick') {
        ctx.beginPath();
        ctx.moveTo(0, armY); ctx.lineTo(18, armY + 16);
        ctx.stroke();
        ctx.strokeStyle = c.cloth;
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(0, hipY); ctx.lineTo(30 + move.reach * 0.7 * extend, -14);
        ctx.stroke();
      } else {
        // Special: weapon raised, then swept forward with an ember glow.
        const glow = phase === 'active' ? 0.5 : 0.15;
        ctx.fillStyle = `rgba(255, 154, 60, ${glow})`;
        ctx.beginPath(); ctx.arc(30, armY - 10, 34, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = c.steel;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(0, armY);
        if (isKala) ctx.lineTo(26 + 70 * extend, armY - 26 + 20 * extend);
        else ctx.lineTo(24 + 56 * extend, armY - 6);
        ctx.stroke();
        if (isKala) {
          ctx.fillStyle = c.steel;
          ctx.beginPath();
          ctx.moveTo(26 + 70 * extend, armY - 26 + 20 * extend);
          ctx.lineTo(52 + 70 * extend, armY - 34 + 20 * extend);
          ctx.lineTo(30 + 70 * extend, armY - 8 + 20 * extend);
          ctx.closePath(); ctx.fill();
        }
      }
    } else if (f.state === ST_BLOCK || f.state === ST_BLOCKSTUN) {
      // Guard up in front.
      ctx.beginPath();
      ctx.moveTo(0, armY); ctx.lineTo(20, armY - 8);
      ctx.moveTo(0, armY); ctx.lineTo(20, armY + 12);
      ctx.stroke();
      if (f.state === ST_BLOCKSTUN) {
        ctx.strokeStyle = '#9fd8ff';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(30, armY, 16, 0, Math.PI * 2); ctx.stroke();
      }
    } else {
      // Guard: one arm forward, one back.
      ctx.beginPath();
      ctx.moveTo(0, armY); ctx.lineTo(18, armY + 4 + Math.sin(t * 4) * 2);
      ctx.moveTo(0, armY); ctx.lineTo(-14, armY + 14);
      ctx.stroke();
      if (isKala) {
        // Sword resting point-down at the side.
        ctx.strokeStyle = c.steel;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-14, armY + 14); ctx.lineTo(-26, armY + 52);
        ctx.stroke();
      } else {
        // Dagger at the hip.
        ctx.strokeStyle = c.steel;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-12, armY + 12); ctx.lineTo(-20, armY + 30);
        ctx.stroke();
      }
    }
    ctx.restore();
    // Red damage flash on the hurt fighter: a translucent glow over the
    // body, fading with flashTime. Drawn after the restore so it sits in
    // world space, upright whatever the pose is.
    if (f.flashTime > 0) {
      const max = f.flashTime > FLASH_TIME.hit ? FLASH_TIME.special : FLASH_TIME.hit;
      ctx.save();
      ctx.globalAlpha = 0.45 * (f.flashTime / max);
      ctx.fillStyle = '#ff2a1e';
      ctx.beginPath();
      ctx.ellipse(f.x, f.y - 78, 48, 82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawEffects(state, time) {
    for (const effect of state.effects) {
      const age = 1 - effect.life / effect.max;
      const alpha = 1 - age;
      if (effect.kind === 'block') {
        ctx.strokeStyle = `rgba(159, 216, 255, ${alpha})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(effect.x, effect.y, 10 + age * 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(220, 240, 255, ${alpha})`;
        ctx.beginPath(); ctx.arc(effect.x, effect.y, 6, 0, Math.PI * 2); ctx.fill();
      } else {
        const spikes = effect.kind === 'special' ? 10 : 7;
        ctx.fillStyle = effect.kind === 'special' ? `rgba(255, 154, 60, ${alpha})` : `rgba(255, 220, 120, ${alpha})`;
        for (let i = 0; i < spikes; i += 1) {
          const angle = (i / spikes) * Math.PI * 2 + effect.seed * 6;
          const len = (effect.kind === 'special' ? 42 : 26) * (1 - age * 0.6);
          ctx.beginPath();
          ctx.moveTo(effect.x, effect.y);
          ctx.lineTo(effect.x + Math.cos(angle) * len, effect.y + Math.sin(angle) * len);
          ctx.lineTo(effect.x + Math.cos(angle + 0.35) * len * 0.4, effect.y + Math.sin(angle + 0.35) * len * 0.4);
          ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.beginPath(); ctx.arc(effect.x, effect.y, 8 * (1 - age), 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawBar(x, y, w, h, shown, actual, flip) {
    ctx.fillStyle = PALETTE.healthBack;
    roundRect(ctx, x, y, w, h, 4); ctx.fill();
    const chipW = (w * Math.max(0, shown)) / 100;
    ctx.fillStyle = PALETTE.healthChip;
    if (flip) ctx.fillRect(x + w - chipW, y, chipW, h);
    else ctx.fillRect(x, y, chipW, h);
    const hpW = (w * Math.max(0, actual)) / 100;
    ctx.fillStyle = PALETTE.health;
    if (flip) ctx.fillRect(x + w - hpW, y, hpW, h);
    else ctx.fillRect(x, y, hpW, h);
    ctx.strokeStyle = PALETTE.text;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 4); ctx.stroke();
  }

  function drawHud(state) {
    const [a, b] = state.fighters;
    for (let i = 0; i < 2; i += 1) {
      const f = state.fighters[i];
      const diff = f.health - shownHealth[i];
      shownHealth[i] += diff * 0.08 + Math.sign(diff) * 0.02;
      if (Math.abs(f.health - shownHealth[i]) < 0.1) shownHealth[i] = f.health;
    }
    text(a.name, 40, 52, 26, PALETTE.p1, 'left', '700 ');
    text(b.name, 1240, 52, 26, PALETTE.p2, 'right', '700 ');
    drawBar(40, 62, 480, 22, shownHealth[0], a.health, false);
    drawBar(760, 62, 480, 22, shownHealth[1], b.health, true);
    // Meter bars.
    ctx.fillStyle = '#12222e';
    ctx.fillRect(40, 92, 300, 10);
    ctx.fillRect(940, 92, 300, 10);
    ctx.fillStyle = PALETTE.meter;
    ctx.fillRect(40, 92, 300 * (a.meter / 100), 10);
    ctx.fillRect(940 + 300 * (1 - b.meter / 100), 92, 300 * (b.meter / 100), 10);
    text(a.meter >= 50 ? 'SPECIAL READY — H' : 'METER', 40, 122, 14, a.meter >= 50 ? PALETTE.meter : PALETTE.muted);
    text(b.meter >= 50 ? 'SPECIAL READY — NUMPAD 3' : 'METER', 1240, 122, 14, b.meter >= 50 ? PALETTE.meter : PALETTE.muted, 'right');
    // Timer.
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath(); ctx.arc(640, 62, 34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(640, 62, 34, 0, Math.PI * 2); ctx.stroke();
    text(String(Math.max(0, Math.ceil(state.timer))), 640, 74, 30, PALETTE.text, 'center', '700 ');
    // Round pips.
    for (let i = 0; i < 2; i += 1) {
      const f = state.fighters[i];
      for (let pip = 0; pip < 2; pip += 1) {
        ctx.fillStyle = pip < f.roundsWon ? PALETTE.health : '#3a2a3a';
        ctx.beginPath();
        ctx.arc(i === 0 ? 560 - pip * 24 : 720 + pip * 24, 62, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    text(`ROUND ${state.round}`, 640, 128, 18, PALETTE.muted, 'center', '700 ');
    // Comeback tag: the fighter trailing by COMEBACK_DEFICIT or more builds
    // meter faster — say so under their meter bar.
    for (let i = 0; i < 2; i += 1) {
      const me = state.fighters[i];
      const foe = state.fighters[1 - i];
      if (foe.health - me.health >= COMEBACK_DEFICIT) {
        text('COMEBACK — +50% METER', i === 0 ? 40 : 1240, 142, 14, PALETTE.meter, i === 0 ? 'left' : 'right', '700 ');
      }
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const w = 640;
    const h = 150 + lines.length * 34;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillStyle = 'rgba(10, 6, 14, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = accent || PALETTE.panelEdge;
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, w, h, 12); ctx.stroke();
    text(title, FIELD.width / 2, y + 72, 46, PALETTE.text, 'center', '700 ');
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, y + 122 + i * 34, 21, PALETTE.muted, 'center');
    });
    if (prompt) text(prompt, FIELD.width / 2, y + h - 28, 22, PALETTE.health, 'center');
  }

  function drawTitle(state, time) {
    const [a, b] = state.fighters;
    text('EMBER DUEL', 640, 150, 84, PALETTE.text, 'center', '800 ');
    text('Two fighters. One ember. Best of three rounds.', 640, 196, 22, PALETTE.muted, 'center');
    text(`${a.name} — ${a.title}`, 300, 330, 24, PALETTE.p1, 'center', '700 ');
    text(`${b.name} — ${b.title}`, 980, 330, 24, PALETTE.p2, 'center', '700 ');
    text('P1: A D move · W jump · S block · F punch · G kick · H special', 640, 382, 18, PALETTE.muted, 'center');
    text('P2: ← → move · ↑ jump · ↓ block · Numpad 1/2/3 punch, kick, special', 640, 410, 18, PALETTE.muted, 'center');
    const s = TITLE_BUTTONS.start;
    const pulse = 0.85 + Math.sin(time * 3) * 0.15;
    ctx.fillStyle = `rgba(255, 90, 42, ${pulse})`;
    roundRect(ctx, s.x, s.y, s.w, s.h, 10); ctx.fill();
    text('START  —  Enter', 640, s.y + 38, 26, '#fff', 'center', '700 ');
    const h = TITLE_BUTTONS.help;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, h.x, h.y, h.w, h.h, 10); ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, h.x, h.y, h.w, h.h, 10); ctx.stroke();
    text('HELP  —  H', 640, h.y + 31, 20, PALETTE.text, 'center', '700 ');
    text('Best of 3 rounds · 60 second timer · specials cost 50 meter', 640, 640, 16, PALETTE.muted, 'center');
  }

  function drawHelp() {
    drawPanel('HOW TO PLAY', [
      'P1 — KALA (red): A/D move, W jump, S block, F punch, G kick, H special.',
      'P2 — RIMBA (teal): ←/→ move, ↑ jump, ↓ block, Numpad 1 punch,',
      'Numpad 2 kick, Numpad 3 special. Mouse: click Start, Help, Rematch.',
      'Block to take chip damage only — then punish. Specials cost 50 meter;',
      'meter builds when you land hits. Behind on health? You build meter',
      '50% faster — and taking hits banks meter too. First to win 2 rounds',
      'takes the match.',
      'P / Esc pauses. Enter starts.',
    ], 'Press H or Enter to go back');
  }

  /** Paint one frame: the stage, the fighters, the HUD or a panel for the screen the game is on. */
  function draw(state, screen, time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // Screen shake on heavy hits: a decaying offset from the world's shake
    // state, driven by elapsed time (not Math.random) so a scene replays
    // exactly the same frame every time.
    if (state.shakeTime > 0 && state.shake > 0) {
      const mag = state.shake * (state.shakeTime / 0.3);
      ctx.translate(Math.sin(state.elapsed * 91) * mag, Math.cos(state.elapsed * 113) * mag * 0.6);
    }
    drawStage(time);
    for (const fighter of state.fighters) drawFighter(fighter);
    drawEffects(state, time);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, time);
      return;
    }
    if (screen === SCREEN_HELP) {
      drawHelp();
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The embers wait for you.'], 'Press P to resume');
    } else if (state.phase === 'intro') {
      // Staged intro: "ROUND N" first, then a big pulsing "FIGHT!" — the
      // bell rings on the switch and inputs stay frozen until FIGHT!.
      if (state.phaseTime < INTRO_ROUND_TIME) {
        text(`ROUND ${state.round}`, 640, 300, 56, PALETTE.text, 'center', '800 ');
        text('Get ready…', 640, 360, 24, PALETTE.muted, 'center');
      } else {
        const pulse = 1 + Math.sin(state.phaseTime * 18) * 0.06;
        ctx.save();
        ctx.translate(640, 330);
        ctx.scale(pulse, pulse);
        text('FIGHT!', 0, 0, 84, PALETTE.health, 'center', '800 ');
        ctx.restore();
      }
    } else if (state.phase === 'roundEnd' && state.roundWinner !== null) {
      const winner = state.fighters[state.roundWinner];
      const scale = 1 + Math.max(0, 0.4 - state.phaseTime) * 0.8;
      ctx.save();
      ctx.translate(640, 300);
      ctx.scale(scale, scale);
      text('K.O.!', 0, 0, 84, PALETTE.ko, 'center', '800 ');
      ctx.restore();
      text(`${winner.name} TAKES ROUND ${state.round}`, 640, 380, 32, PALETTE.text, 'center', '700 ');
    } else if (state.phase === 'roundEnd' && state.roundWinner === null) {
      text('DRAW — ROUND REPLAYED', 640, 320, 44, PALETTE.text, 'center', '800 ');
    } else if (screen === SCREEN_MATCH_END && state.winner !== null) {
      const winner = state.fighters[state.winner];
      drawPanel(`${winner.name} WINS THE MATCH!`, [
        `${winner.name} — ${winner.title} — takes it ${winner.roundsWon} rounds to ${state.fighters[1 - state.winner].roundsWon}.`,
        'A rematch is one click away.',
      ], '');
      const r = TITLE_BUTTONS.rematch;
      ctx.fillStyle = PALETTE.p1;
      roundRect(ctx, r.x, r.y, r.w, r.h, 10); ctx.fill();
      text('REMATCH  —  Enter', 640, r.y + 38, 26, '#fff', 'center', '700 ');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
