import AsyncStorage from '@react-native-async-storage/async-storage';
import { AudioPlayer, AudioSource, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useSyncExternalStore } from 'react';

export type Sound = 'drop' | 'pick' | 'capture' | 'win' | 'notify';
/** Realistic: recorded seeds and wood (assets/sounds/real). Classic: synthesized tones. */
export type SoundStyle = 'realistic' | 'classic';

/** Each sound has one or more takes; varied takes keep sowing from sounding mechanical. */
const SETS: Record<SoundStyle, Record<Sound, AudioSource[]>> = {
  realistic: {
    drop: [
      require('../../assets/sounds/real/drop_0.wav'),
      require('../../assets/sounds/real/drop_1.wav'),
      require('../../assets/sounds/real/drop_2.wav'),
      require('../../assets/sounds/real/drop_3.wav'),
      require('../../assets/sounds/real/drop_4.wav'),
    ],
    pick: [require('../../assets/sounds/real/pick_0.wav'), require('../../assets/sounds/real/pick_1.wav')],
    capture: [
      require('../../assets/sounds/real/capture_0.wav'),
      require('../../assets/sounds/real/capture_1.wav'),
      require('../../assets/sounds/real/capture_2.wav'),
    ],
    win: [require('../../assets/sounds/real/win.wav')],
    // A soft two-note chime for something new in the notifications (the same in both styles).
    notify: [require('../../assets/sounds/notify.wav')],
  },
  classic: {
    drop: [require('../../assets/sounds/drop.wav')],
    pick: [require('../../assets/sounds/pick.wav')],
    capture: [require('../../assets/sounds/capture.wav')],
    win: [require('../../assets/sounds/win.wav')],
    notify: [require('../../assets/sounds/notify.wav')],
  },
};

/** Sowing drops a seed every ~240 ms, so a few players take turns to avoid cutting each other off. */
const MIN_PLAYERS: Record<Sound, number> = { drop: 3, pick: 2, capture: 1, win: 1, notify: 1 };
const ENABLED_KEY = 'bao.sound';
const STYLE_KEY = 'bao.soundStyle';

interface Bank {
  /** Players for each take of a sound (a take may have several, to overlap). */
  players: Record<Sound, AudioPlayer[][]>;
  last: Record<Sound, number>;
  turn: number;
}
const banks: Partial<Record<SoundStyle, Bank>> = {};

let enabled = true;
let style: SoundStyle = 'realistic';
let modeSet = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

AsyncStorage.multiGet([ENABLED_KEY, STYLE_KEY])
  .then(([[, on], [, st]]) => {
    if (on === 'off') enabled = false;
    if (st === 'classic' || st === 'realistic') style = st;
    notify();
  })
  .catch(() => {});

function bank(s: SoundStyle): Bank {
  const existing = banks[s];
  if (existing) return existing;
  if (!modeSet) {
    // Sound effects: mix with music the player may be listening to, and respect the silent switch.
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    modeSet = true;
  }
  const make = (sound: Sound) => {
    const takes = SETS[s][sound];
    const each = Math.max(1, Math.ceil(MIN_PLAYERS[sound] / takes.length));
    return takes.map((src) => Array.from({ length: each }, () => createAudioPlayer(src)));
  };
  const b: Bank = {
    players: { drop: make('drop'), pick: make('pick'), capture: make('capture'), win: make('win'), notify: make('notify') },
    last: { drop: -1, pick: -1, capture: -1, win: -1, notify: -1 },
    turn: 0,
  };
  banks[s] = b;
  return b;
}

export function playSound(sound: Sound): void {
  if (!enabled) return;
  try {
    const b = bank(style);
    const takes = b.players[sound];
    // A random take, never the same one twice running.
    let i = Math.floor(Math.random() * takes.length);
    if (takes.length > 1 && i === b.last[sound]) i = (i + 1) % takes.length;
    b.last[sound] = i;
    const players = takes[i]!;
    const p = players[b.turn++ % players.length]!;
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // Sound is a nicety: never let it break a game (e.g. web before the first tap).
  }
}

export function setEnabled(on: boolean): void {
  enabled = on;
  AsyncStorage.setItem(ENABLED_KEY, on ? 'on' : 'off').catch(() => {});
  notify();
}

export function setSoundStyle(s: SoundStyle): void {
  style = s;
  AsyncStorage.setItem(STYLE_KEY, s).catch(() => {});
  notify();
  playSound('drop'); // a taste of the new style
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Whether sound is on, and a toggle; shared by every screen. */
export function useSound(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribe, () => enabled);
  return [on, () => setEnabled(!on)];
}

/** Which sound set plays, and a toggle between them. */
export function useSoundStyle(): [SoundStyle, () => void] {
  const s = useSyncExternalStore(subscribe, () => style);
  return [s, () => setSoundStyle(s === 'realistic' ? 'classic' : 'realistic')];
}
