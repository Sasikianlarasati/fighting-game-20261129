// All sound is synthesized with WebAudio — oscillators and filtered noise,
// no audio files. The context is created on the first user gesture (browsers
// block audio before one), so the title screen stays silent until the player
// presses a key or clicks. The music is a short looping groove: a low bass
// line, a kick on the beat and a hat tick, scheduled a bar ahead.

const MUSIC_BPM = 112;
const BEAT = 60 / MUSIC_BPM;
const BASS_LINE = [55, 0, 55, 65.41, 55, 0, 49, 58.27];

export function createAudio() {
  let context = null;
  let master = null;
  let musicOn = false;
  let nextBar = 0;
  let barIndex = 0;
  let timer = null;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** Call from any user gesture; starts the music the first time it runs. */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume();
    if (!musicOn) {
      musicOn = true;
      nextBar = context.currentTime + 0.1;
      barIndex = 0;
      timer = window.setInterval(scheduleMusic, 120);
    }
  }

  function tone(freq, dur, type, gain, when = 0, slideTo = 0) {
    if (!context) return;
    const t = context.currentTime + when;
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(amp);
    amp.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, filterFreq, when = 0) {
    if (!context) return;
    const t = context.currentTime + when;
    const length = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const amp = context.createGain();
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    source.start(t);
  }

  function scheduleMusic() {
    if (!context) return;
    while (nextBar < context.currentTime + 0.35) {
      const barStart = nextBar - context.currentTime;
      for (let beat = 0; beat < 4; beat += 1) {
        const when = barStart + beat * BEAT;
        // Kick on every beat, hat tick off the beat.
        tone(120, 0.12, 'sine', 0.5, when, 40);
        noise(0.03, 0.08, 6000, when + BEAT / 2);
        const note = BASS_LINE[(barIndex * 4 + beat) % BASS_LINE.length];
        if (note) tone(note, BEAT * 0.9, 'sawtooth', 0.12, when);
      }
      nextBar += BEAT * 4;
      barIndex += 1;
    }
  }

  return {
    unlock,
    hit() { tone(180, 0.09, 'square', 0.35, 0, 60); noise(0.08, 0.3, 900); },
    block() { tone(520, 0.06, 'triangle', 0.3); noise(0.05, 0.2, 3200); },
    special() { tone(90, 0.4, 'sawtooth', 0.4, 0, 420); noise(0.35, 0.35, 1400); },
    ko() { tone(70, 0.7, 'sawtooth', 0.5, 0, 30); noise(0.6, 0.4, 500); },
    bell() { tone(880, 0.5, 'sine', 0.35); tone(1318, 0.4, 'sine', 0.2, 0.02); },
    click() { tone(660, 0.06, 'triangle', 0.25); },
    jump() { tone(300, 0.12, 'sine', 0.15, 0, 620); },
    stop() {
      if (timer !== null) window.clearInterval(timer);
      timer = null;
      musicOn = false;
    },
  };
}
