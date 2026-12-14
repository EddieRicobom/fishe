import './ui/style.css';
import { SwimInput, touchMode } from './ui/touch';
import { Game } from './core/game';
import { clamp } from './core/world';
import type { ActionResult, Quality } from './core/types';
import { World } from './render/renderer';
import { Hub } from './ui/hub';
import { hud, updateHud } from './ui/hud';
import { dialog, title, type Page } from './ui/menu';
import { pt } from './data/pt';
import { Sound } from './audio/sound';

const ui = document.getElementById('ui')!,
  modal = document.getElementById('modal')!,
  canvas = document.querySelector('canvas')!,
  feedback = document.getElementById('feedback')!;
const game = new Game(),
  audio = new Sound();
const swim = new SwimInput();
let rodPointer: number | undefined;
document.body.classList.toggle(
  'touch',
  matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0,
);
const keys = new Set<string>();
let world: World | undefined,
  hub: Hub,
  page: Page | undefined,
  playing = false,
  shown = '',
  yaw = 0,
  pitch = 0,
  held = false,
  toastTimer = 0,
  oldVolume = 0.7;
let previous = performance.now();
const abort = new AbortController();
function on<K extends keyof WindowEventMap>(event: K, fn: (e: WindowEventMap[K]) => void) {
  window.addEventListener(event, fn, { signal: abort.signal });
}
function toast(text: string, life = 2800) {
  clearTimeout(toastTimer);
  feedback.textContent = text;
  toastTimer = window.setTimeout(() => (feedback.textContent = ''), life);
}
function reset() {
  swim.reset();
  rodPointer = undefined;
  held = false;
  keys.clear();
  if (document.pointerLockElement) document.exitPointerLock();
}
function mouse() {
  if (
    !playing ||
    page ||
    game.state.scene !== 'dive' ||
    document.pointerLockElement ||
    touchMode() ||
    !ui.requestPointerLock
  )
    return;
  try {
    void ui.requestPointerLock()?.catch(() => {});
  } catch {
    /* fallback to relative motion */
  }
}
function popup(next?: Page) {
  page = next;
  if (page) reset();
  modal.innerHTML = page ? dialog(page, game.state.settings) : '';
  ui.inert = !!page;
  if (page) modal.querySelector<HTMLButtonElement>('.choice')?.focus();
  else mouse();
  previous = performance.now();
}
function back() {
  popup(playing && page !== 'pause' ? 'pause' : undefined);
}
function pause() {
  if (page || !playing) return;
  game.save();
  popup('pause');
}
function show() {
  reset();
  toast('');
  if (!playing) {
    shown = '';
    ui.innerHTML = title(game.hasSave(), game.state.settings.masterVolume);
    return;
  }
  shown = game.state.scene;
  if (shown === 'hub') {
    hub = new Hub(ui, game, events, pause);
    hub.render();
  } else {
    const player = game.state.expedition!.player;
    yaw = player.yaw;
    pitch = player.pitch;
    ui.innerHTML = hud(shown === 'dive');
    if (shown === 'dive') mouse();
  }
  previous = performance.now();
}
function events() {
  const queue = game.takeEvents();
  if (playing && shown !== game.state.scene) show();
  for (const event of queue) {
    audio.play(event.type);
    world?.event(event);
  }
  const highlight =
    queue.find((e) => e.type === 'rescue' || e.type === 'unlock') ??
    queue.find((e) => e.type === 'catch') ??
    queue.find(
      (e) =>
        !['scene', 'hook', 'cast', 'bite', 'shot', 'upgrade', 'sale', 'order'].includes(e.type) &&
        e.message,
    );
  if (highlight?.message) {
    const fish = queue.filter((e) => e.record);
    toast(
      highlight.message +
        (highlight.record
          ? ' · ' + pt.levels[highlight.record.rarity] + (fish.length > 1 ? ' ×' + fish.length : '')
          : ''),
      highlight.type === 'rescue' ? 5500 : 2400,
    );
  }
}
function act(r: ActionResult) {
  events();
  if (!r.ok) toast(r.message);
}
function start(fresh: boolean) {
  if (!world) {
    if (!canvas.getContext('webgl2', { powerPreference: 'high-performance' })) {
      toast(pt.noWebGL);
      return;
    }
    world = new World(canvas);
  }
  if (fresh) {
    const result = game.newGame();
    if (!result.ok) window.setTimeout(() => toast(pt.unavailable), 0);
  }
  playing = true;
  page = undefined;
  modal.replaceChildren();
  ui.inert = false;
  show();
  events();
}
function button(action: string) {
  switch (action) {
    case 'new':
      if (game.hasSave()) popup('confirm');
      else start(true);
      break;
    case 'start':
      start(true);
      break;
    case 'resume':
      if (playing) popup();
      else start(false);
      break;
    case 'full':
      if (document.fullscreenElement) void document.exitFullscreen();
      else if (document.fullscreenEnabled)
        void document.documentElement.requestFullscreen().catch(() => {});
      break;
    case 'sound': {
      const s = game.state.settings;
      if (s.masterVolume) oldVolume = s.masterVolume;
      s.masterVolume = s.masterVolume ? 0 : oldVolume;
      audio.level(s.masterVolume);
      if (game.hasSave()) game.save();
      show();
      break;
    }
    case 'settings':
    case 'controls':
    case 'credits':
      popup(action);
      break;
    case 'pause':
      pause();
      break;
    case 'back':
      back();
      break;
    case 'save':
      toast(game.save().message);
      break;
    case 'exit': {
      const result = game.save();
      if (!result.ok) {
        toast(result.message);
        break;
      }
      playing = false;
      popup();
      show();
      break;
    }
    case 'dive':
      act(game.startDive());
      break;
    case 'port':
      act(game.returnToHub());
      break;
  }
}
on('input', (e) => {
  const input = e.target;
  if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) return;
  const settings = game.state.settings;
  if (input.id === 'quality') settings.quality = input.value as Quality;
  if (input.id === 'masterVolume') {
    settings.masterVolume = Number(input.value);
    audio.level(settings.masterVolume);
  }
  if (input.id === 'mouseSensitivity') settings.mouseSensitivity = Number(input.value);
  if (input.id === 'reducedMotion' && input instanceof HTMLInputElement)
    settings.reducedMotion = input.checked;
  if (game.hasSave()) game.save();
  if (!playing) show();
});
on('click', (e) => {
  const target = (e.target as HTMLElement).closest('button');
  if (!target) return;
  audio.unlock(game.state.settings.masterVolume);
  audio.play('ui');
  if (target.dataset.act) button(target.dataset.act);
});
on('pointerdown', (e) => {
  if (e.pointerType === 'touch') document.body.classList.add('touch');
  else if (e.pointerType === 'mouse' && !(e.target as HTMLElement).closest('[data-touch]'))
    document.body.classList.remove('touch');
  if (e.button !== 0 || page || !playing) return;
  const btn = (e.target as HTMLElement).closest('button');
  if (shown === 'dive' && (e.pointerType === 'touch' || btn?.dataset.touch)) {
    if (btn && !btn.dataset.touch) return;
    e.preventDefault();
    const kind =
      btn?.dataset.touch ??
      (e.target as HTMLElement).closest<HTMLElement>('[data-touch]')?.dataset.touch ??
      'look';
    const surface = (e.target as HTMLElement).closest<HTMLElement>('[data-touch]') ?? ui;
    if (kind === 'look' || kind === 'move' || kind === 'up' || kind === 'down')
      swim.begin(e, kind, surface);
    else if (kind === 'surface') act(game.surface());
    else if (kind === 'fire') act(game.fire());
    else if (kind === 'switch') act(game.switchWeapon());
    else if (kind === 'dodge') act(game.dodge());
    else if (kind === 'lure') act(game.distract());
    return;
  }
  if (btn && btn.dataset.act !== 'rod') return;
  if (shown === 'boat') {
    if (held) return;
    rodPointer = e.pointerId;
    held = true;
    act(game.rodAction());
  } else if (shown === 'dive') {
    mouse();
    act(game.fire());
  }
});
function release(e: PointerEvent) {
  swim.end(e.pointerId);
  if (rodPointer === e.pointerId) {
    held = false;
    rodPointer = undefined;
  }
}
on('pointerup', release);
on('pointercancel', release);
on('lostpointercapture', release);
on('pointermove', (e) =>
  swim.move(e, (dx, dy) => {
    const speed = 0.0025 + game.state.settings.mouseSensitivity * 0.008;
    yaw -= dx * speed;
    pitch = clamp(pitch - dy * speed, -1.42, 1.42);
  }),
);
on('contextmenu', (e) => {
  if (playing && !page && shown !== 'hub') e.preventDefault();
});
on('mousemove', (e) => {
  if (!playing || page || shown !== 'dive' || (touchMode() && !document.pointerLockElement)) return;
  const speed = 0.001 + game.state.settings.mouseSensitivity * 0.0048;
  if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
  yaw -= e.movementX * speed;
  pitch = clamp(pitch - e.movementY * speed, -1.42, 1.42);
});
on('keydown', (e) => {
  if (e.code === 'Escape' || (e.code === 'KeyP' && playing)) {
    if (!e.repeat) {
      if (page) back();
      else pause();
    }
    return;
  }
  if (page || (e.ctrlKey && e.code !== 'ControlLeft') || e.metaKey || e.altKey) return;
  if (!playing) {
    if (e.code === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
      audio.unlock(game.state.settings.masterVolume);
      start(!game.hasSave());
    }
    return;
  }
  if (shown === 'hub') return;
  if (e.code === 'Space' || e.code === 'ControlLeft') e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (shown === 'boat') {
    if (e.code === 'KeyE') act(game.startDive());
    else if (e.code === 'KeyV') act(game.returnToHub());
    else if (e.code === 'Space') act(game.rodAction());
  } else {
    if (e.code === 'KeyE') act(game.surface());
    if (e.code === 'KeyQ') act(game.switchWeapon());
    if (e.code === 'KeyR') act(game.dodge());
    if (e.code === 'KeyF') act(game.distract());
  }
});
on('keyup', (e) => keys.delete(e.code));
on('resize', () => {
  swim.reset();
  held = false;
  rodPointer = undefined;
});
on('blur', pause);
on('pagehide', () => {
  if (playing) game.save();
});
document.addEventListener(
  'visibilitychange',
  () => {
    if (document.hidden) pause();
  },
  { signal: abort.signal },
);
document.addEventListener(
  'pointerlockchange',
  () => {
    if (!document.pointerLockElement && shown === 'dive' && !page && playing) pause();
  },
  { signal: abort.signal },
);
const pressed = (code: string) => Number(keys.has(code));
function loop(now: number) {
  const dt = clamp((now - previous) / 1000, 0, 0.25);
  previous = now;
  if (playing && !page && world) {
    const look = dt * 1.64;
    yaw += (pressed('ArrowLeft') - pressed('ArrowRight')) * look;
    pitch = clamp(pitch + (pressed('ArrowUp') - pressed('ArrowDown')) * look, -1.42, 1.42);
    game.tick(dt, {
      yaw,
      pitch,
      forward: swim.forward + pressed('KeyW') - pressed('KeyS'),
      strafe: swim.strafe + pressed('KeyD') - pressed('KeyA'),
      vertical:
        swim.vertical + pressed('Space') - Number(keys.has('KeyC') || keys.has('ControlLeft')),
      sprint: swim.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight'),
      reel: held || keys.has('Space'),
    });
    events();
    world.frame(game.state, game.stats(), shown === 'hub' ? hub.tank : null, dt);
    if (shown !== 'hub') updateHud(game, world);
    audio.tick(shown === 'dive');
  }
  frame = requestAnimationFrame(loop);
}
let frame = requestAnimationFrame(loop);
show();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    abort.abort();
    cancelAnimationFrame(frame);
    world?.destroy();
  });
