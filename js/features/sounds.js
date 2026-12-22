/* ---------- sounds: ambient sound and the end-of-session chime, made with Web Audio ---------- */
// Every sound is generated in the browser (no audio files): noise shaped by filters for rain,
// cafe and white noise, and slow soft chords over vinyl crackle for lo-fi. The audio starts
// only after a tap, as browsers require. The volume is kept on this device (padhai-v2-sound).

export const SOUNDS = [
  { id: 'rain', label: 'Rain' },
  { id: 'lofi', label: 'Soft lo-fi' },
  { id: 'cafe', label: 'Café' },
  { id: 'white', label: 'White noise' },
];
export const SOUND_KEY = 'padhai-v2-sound';

let context = null;
let master = null;
let current = null; // { id, stop() }

const readVolume = () => {
  try {
    const value = Number(JSON.parse(localStorage.getItem(SOUND_KEY))?.volume);
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5;
  } catch {
    return 0.5;
  }
};
export const soundVolume = readVolume;
export const playingSound = () => current?.id ?? null;

/** Create (or wake) the audio context. Call from a tap, so the browser lets sound play. */
export const unlockAudio = () => {
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Context) return null;
  try {
    context ??= new Context();
    if (!master) {
      master = context.createGain();
      master.gain.value = readVolume() * 0.8;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  } catch {
    return null; // no sound on this device; everything else still works
  }
};

const noiseBuffer = colour => {
  const length = context.sampleRate * 4;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  const pink = [0, 0, 0];
  for (let index = 0; index < length; index++) {
    const white = Math.random() * 2 - 1;
    if (colour === 'brown') {
      last = (last + 0.02 * white) / 1.02;
      data[index] = last * 3.5;
    } else if (colour === 'pink') {
      pink[0] = 0.997 * pink[0] + 0.029591 * white;
      pink[1] = 0.985 * pink[1] + 0.032534 * white;
      pink[2] = 0.95 * pink[2] + 0.048056 * white;
      data[index] = (pink[0] + pink[1] + pink[2] + white * 0.05) * 3;
    } else data[index] = white;
  }
  return buffer;
};

/** A looping noise source through a chain of filters into `output`. */
const noise = (colour, filters, level, output) => {
  const source = context.createBufferSource();
  source.buffer = noiseBuffer(colour);
  source.loop = true;
  let node = source;
  for (const [type, frequency, q = 0.7] of filters) {
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    node.connect(filter);
    node = filter;
  }
  const gain = context.createGain();
  gain.gain.value = level;
  node.connect(gain);
  gain.connect(output);
  source.start();
  return source;
};

/** A short soft note: an oscillator with a gentle attack and release. */
const note = (frequency, at, length, level, output, type = 'sine') => {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + Math.min(0.4, length / 4));
  gain.gain.linearRampToValueAtTime(0, at + length);
  oscillator.connect(gain);
  gain.connect(output);
  oscillator.start(at);
  oscillator.stop(at + length + 0.05);
};

const BUILDERS = {
  rain: output => ({ sources: [noise('pink', [['highpass', 500], ['lowpass', 7000]], 0.5, output), noise('brown', [['lowpass', 250]], 0.45, output)], timers: [] }),
  white: output => ({ sources: [noise('white', [['lowpass', 9000]], 0.18, output)], timers: [] }),
  cafe: output => {
    const sources = [noise('brown', [['bandpass', 450, 0.6]], 0.9, output), noise('pink', [['bandpass', 1200, 0.9]], 0.12, output)];
    // Now and then, a cup set down on a saucer
    const clink = () => note(2200 + Math.random() * 1600, context.currentTime + 0.05, 0.35, 0.02, output);
    return { sources, timers: [setInterval(() => Math.random() < 0.5 && clink(), 1400)] };
  },
  lofi: output => {
    const sources = [noise('white', [['highpass', 2500], ['lowpass', 6000]], 0.012, output)];
    const tone = context.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 1100;
    tone.connect(output);
    const chords = [
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 349.23],
      [164.81, 196.0, 246.94, 293.66],
    ];
    let step = 0;
    const play = () => {
      const at = context.currentTime + 0.05;
      for (const frequency of chords[step % chords.length]) note(frequency, at, 3.1, 0.035, tone, 'triangle');
      note(chords[step % chords.length][0] / 2, at, 3.1, 0.05, tone, 'sine');
      step += 1;
    };
    play();
    return { sources, timers: [setInterval(play, 3000)] };
  },
};

/** Stop the playing sound with a short fade. */
export const stopSound = () => {
  if (!current) return;
  current.stop();
  current = null;
};

/** Play a sound, or stop it if it's the one playing. Returns the id now playing, or null. */
export const toggleSound = id => {
  const wasPlaying = playingSound();
  stopSound();
  if (wasPlaying === id || !BUILDERS[id] || !unlockAudio()) return null;
  try {
    const output = context.createGain();
    output.gain.setValueAtTime(0, context.currentTime);
    output.gain.linearRampToValueAtTime(1, context.currentTime + 0.8);
    output.connect(master);
    const { sources, timers } = BUILDERS[id](output);
    current = {
      id,
      stop: () => {
        timers.forEach(clearInterval);
        const end = context.currentTime + 0.4;
        output.gain.cancelScheduledValues(context.currentTime);
        output.gain.setValueAtTime(output.gain.value, context.currentTime);
        output.gain.linearRampToValueAtTime(0, end);
        for (const source of sources) source.stop(end + 0.05);
        setTimeout(() => output.disconnect(), 600);
      },
    };
    return id;
  } catch {
    current = null;
    return null;
  }
};

/** Change the volume (0 to 1) and remember it on this device. */
export const setVolume = volume => {
  const value = Math.min(1, Math.max(0, Number(volume) || 0));
  try {
    localStorage.setItem(SOUND_KEY, JSON.stringify({ volume: value }));
  } catch {
    // storage full: the volume still changes for now
  }
  if (master) master.gain.setTargetAtTime(value * 0.8, context.currentTime, 0.05);
};

/** Two soft rising notes when a session ends. */
export const chime = () => {
  if (!unlockAudio()) return;
  try {
    const at = context.currentTime + 0.05;
    note(659.25, at, 0.6, 0.12, master);
    note(880, at + 0.28, 0.9, 0.12, master);
  } catch {
    // no sound: the toast still says the session ended
  }
};

/** Chips for each sound and a volume slider. Ids are prefixed so two copies can be on screen. */
export const soundControls = prefix => {
  const playing = playingSound();
  return `
    <div class="sound-controls">
      <div class="chips sound-chips" role="group" aria-label="Background sound">
        ${SOUNDS.map(sound => `<button type="button" class="chip" id="${prefix}-sound-${sound.id}" data-sound="${sound.id}" aria-pressed="${sound.id === playing}">${sound.label}</button>`).join('')}
      </div>
      <div class="field sound-volume">
        <label for="${prefix}-volume">Volume</label>
        <input type="range" id="${prefix}-volume" data-sound-volume min="0" max="1" step="0.05" value="${readVolume()}">
      </div>
    </div>`;
};

/** v1's sound controls for Home: a sound to choose, Play or Stop, and the volume. */
export const soundPicker = prefix => {
  const playing = playingSound();
  return `
    <div class="sound-picker">
      <div class="sound-pick-row">
        <label class="sr-only" for="${prefix}-sound">Background sound</label>
        <select id="${prefix}-sound" data-sound-pick>${SOUNDS.map(sound => `<option value="${sound.id}"${sound.id === (playing ?? 'rain') ? ' selected' : ''}>${sound.label}</option>`).join('')}</select>
        <button type="button" class="btn" id="${prefix}-sound-play" data-sound-play aria-pressed="${Boolean(playing)}">${playing ? 'Stop' : 'Play'}</button>
      </div>
      <label class="sr-only" for="${prefix}-volume">Volume</label>
      <input type="range" class="sound-range" id="${prefix}-volume" data-sound-volume min="0" max="1" step="0.05" value="${readVolume()}">
    </div>`;
};

/** Keep every copy of the controls showing the same state. */
export const paintSounds = () => {
  const playing = playingSound();
  for (const chip of document.querySelectorAll('[data-sound]')) chip.setAttribute('aria-pressed', String(chip.dataset.sound === playing));
  for (const button of document.querySelectorAll('[data-sound-play]')) {
    button.textContent = playing ? 'Stop' : 'Play';
    button.setAttribute('aria-pressed', String(Boolean(playing)));
  }
  if (playing) for (const select of document.querySelectorAll('[data-sound-pick]')) select.value = playing;
};

/** One listener for every sound control, wherever it is drawn. Call once. */
export const initSounds = () => {
  document.addEventListener('click', event => {
    const chip = event.target.closest('[data-sound]');
    const play = event.target.closest('[data-sound-play]');
    if (chip) toggleSound(chip.dataset.sound);
    // Play starts the chosen sound; Stop stops whatever is playing
    else if (play) toggleSound(playingSound() ?? play.closest('.sound-picker')?.querySelector('[data-sound-pick]')?.value);
    else return;
    paintSounds();
  });
  // Choosing another sound while one plays switches to it
  document.addEventListener('change', event => {
    if (!event.target.matches?.('[data-sound-pick]')) return;
    if (playingSound() && playingSound() !== event.target.value) {
      toggleSound(event.target.value);
      paintSounds();
    }
  });
  document.addEventListener('input', event => {
    if (!event.target.matches?.('[data-sound-volume]')) return;
    setVolume(event.target.value);
    for (const slider of document.querySelectorAll('[data-sound-volume]')) if (slider !== event.target) slider.value = event.target.value;
  });
};
