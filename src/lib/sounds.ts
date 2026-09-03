const STORAGE_KEY = "examkit-sound";
const CHANGE_EVENT = "examkit-sound";

export type SoundName =
  | "tap"
  | "tick"
  | "drop"
  | "copy"
  | "correct"
  | "wrong"
  | "success";

let context: AudioContext | null = null;

function enabled() {
  if (typeof window === "undefined") {
    return false;
  }

  return window.localStorage.getItem(STORAGE_KEY) !== "off";
}

export function isSoundEnabled() {
  return enabled();
}

export function setSoundEnabled(value: boolean) {
  window.localStorage.setItem(STORAGE_KEY, value ? "on" : "off");
  window.dispatchEvent(new Event(CHANGE_EVENT));

  if (!value) {
    void context?.suspend();
    return;
  }

  void ensureContext();
}

export function subscribeSoundEnabled(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", listener);

  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

async function ensureContext() {
  if (typeof window === "undefined") {
    return null;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) {
    return null;
  }

  if (!context) {
    context = new AudioCtx();
  }

  if (context.state === "suspended") {
    await context.resume();
  }

  return context;
}

function tone(
  ctx: AudioContext,
  {
    frequency,
    duration,
    type = "sine",
    gain = 0.05,
    delay = 0,
    attack = 0.008,
    detune = 0,
  }: {
    frequency: number;
    duration: number;
    type?: OscillatorType;
    gain?: number;
    delay?: number;
    attack?: number;
    detune?: number;
  },
) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const start = ctx.currentTime + delay;

  osc.type = type;
  osc.frequency.value = frequency;
  osc.detune.value = detune;
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

function rustle(ctx: AudioContext) {
  const length = Math.floor(ctx.sampleRate * 0.09);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }

  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  const start = ctx.currentTime;

  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.value = 1400;
  filter.Q.value = 0.7;
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(0.045, start + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
  source.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  source.start(start);
}

function playIn(ctx: AudioContext, name: SoundName) {
  switch (name) {
    case "tap":
      tone(ctx, { frequency: 1640, duration: 0.05, gain: 0.035, type: "triangle" });
      break;
    case "tick":
      tone(ctx, { frequency: 980, duration: 0.04, gain: 0.03, type: "sine" });
      break;
    case "copy":
      tone(ctx, { frequency: 1320, duration: 0.05, gain: 0.03, type: "triangle" });
      tone(ctx, {
        frequency: 1760,
        duration: 0.06,
        gain: 0.028,
        delay: 0.05,
        type: "triangle",
      });
      break;
    case "drop":
      rustle(ctx);
      tone(ctx, { frequency: 220, duration: 0.08, gain: 0.04, type: "sine" });
      break;
    case "correct":
      tone(ctx, { frequency: 523.25, duration: 0.12, gain: 0.045, type: "triangle" });
      tone(ctx, {
        frequency: 659.25,
        duration: 0.16,
        gain: 0.04,
        delay: 0.08,
        type: "triangle",
      });
      break;
    case "wrong":
      tone(ctx, { frequency: 196, duration: 0.14, gain: 0.05, type: "sine" });
      tone(ctx, {
        frequency: 164.8,
        duration: 0.18,
        gain: 0.035,
        delay: 0.02,
        type: "sine",
      });
      break;
    case "success":
      tone(ctx, { frequency: 523.25, duration: 0.12, gain: 0.04, type: "triangle" });
      tone(ctx, {
        frequency: 659.25,
        duration: 0.14,
        gain: 0.038,
        delay: 0.09,
        type: "triangle",
      });
      tone(ctx, {
        frequency: 783.99,
        duration: 0.22,
        gain: 0.042,
        delay: 0.18,
        type: "triangle",
      });
      break;
  }
}

export function playSound(name: SoundName) {
  if (!enabled()) {
    return;
  }

  void ensureContext().then((ctx) => {
    if (!ctx || !enabled()) {
      return;
    }

    playIn(ctx, name);
  });
}
