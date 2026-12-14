import type { ControlAction, Settings } from './types';

export const CONTROL_ACTIONS: readonly ControlAction[] = [
  'rod',
  'interact',
  'port',
  'weapon',
  'dodge',
  'lure',
  'forward',
  'back',
  'left',
  'right',
  'up',
  'down',
  'sprint',
  'pause',
];

export const DEFAULT_BINDINGS: Record<ControlAction, string> = {
  rod: 'Space',
  interact: 'KeyE',
  port: 'KeyV',
  weapon: 'KeyQ',
  dodge: 'KeyR',
  lure: 'KeyF',
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  up: 'Space',
  down: 'KeyC',
  sprint: 'ShiftLeft',
  pause: 'KeyP',
};

export const DEFAULT_SETTINGS: Settings = {
  quality: 'auto',
  masterVolume: 0.7,
  mouseSensitivity: 0.5,
  reducedMotion: false,
  highContrast: false,
  largeText: false,
  subtitles: true,
  bindings: { ...DEFAULT_BINDINGS },
};

export function isControlAction(value: string): value is ControlAction {
  return (CONTROL_ACTIONS as readonly string[]).includes(value);
}

const KEY_LABELS: Record<string, string> = {
  Space: 'Espaço',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl',
  AltLeft: 'Alt',
  AltRight: 'Alt',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Backspace: 'Backspace',
  Tab: 'Tab',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
};

export function keyName(code: string): string {
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code || '—';
}
