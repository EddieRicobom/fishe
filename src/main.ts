import './ui/style.css';
import { SwimInput, touchMode } from './ui/touch';
import { Game } from './core/game';
import { orderReason } from './core/economy';
import { CONTROL_ACTIONS, DEFAULT_BINDINGS, isControlAction, keyName } from './core/controls';
import { clamp } from './core/world';
import type { ActionResult, ControlAction, GameEvent, Quality } from './core/types';
import { World } from './render/renderer';
import { Hub } from './ui/hub';
import { hud, updateHud } from './ui/hud';
import { dialog, title, type Page } from './ui/menu';
import { pt } from './data/pt';
import { ORDERS } from './data/progression';
import { Sound } from './audio/sound';
import { CatchFeedback, showExpeditionRecap } from './ui/recap';

const ui = document.getElementById('ui')!,
  modal = document.getElementById('modal')!,
  canvas = document.querySelector('canvas')!,
  feedback = document.getElementById('feedback')!,
  captions = document.getElementById('captions')!;
const game = new Game(),
  audio = new Sound();
const swim = new SwimInput();
const catchFeedback = new CatchFeedback(feedback);
let tripProgress: { trip: number; xp: number; stockSize: number; resumed: boolean } | undefined;
let rodPointer: number | undefined;
document.body.classList.toggle(
  'touch',
  matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0,
);
const keys = new Set<string>();
let world: World | undefined,
  hub: Hub,
  page: Page | undefined,
  remapping: ControlAction | null = null,
  hudDirty = false,
  playing = false,
  shown = '',
  yaw = 0,
  pitch = 0,
  held = false,
  toastTimer = 0,
  oldVolume = 0.7;
let previous = performance.now();
const abort = new AbortController();
type CaptionEntry = { id: number; text: string };
let captionEntries: CaptionEntry[] = [];
let captionSequence = 0;
const escapeText = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const bind = (action: ControlAction) => game.state.settings.bindings[action];
const isCode = (code: string, action: ControlAction) => bind(action) === code;

function on<K extends keyof WindowEventMap>(event: K, fn: (e: WindowEventMap[K]) => void) {
  window.addEventListener(event, fn, { signal: abort.signal });
}
function toast(text: string, life = 2800) {
  clearTimeout(toastTimer);
  feedback.textContent = text;
  toastTimer = window.setTimeout(() => (feedback.textContent = ''), life);
}
function renderCaptions() {
  captions.innerHTML = captionEntries.map((entry) => `<p>${escapeText(entry.text)}</p>`).join('');
}
function clearCaptions() {
  captionEntries = [];
  captions.replaceChildren();
}
function pushCaption(event: GameEvent) {
  if (!game.state.settings.subtitles) return;
  const cue = pt.captions[event.type] ?? '';
  const text = [cue ? `[Som: ${cue}]` : '', event.message ?? ''].filter(Boolean).join(' ');
  if (!text) return;
  const entry: CaptionEntry = { id: ++captionSequence, text };
  captionEntries = [...captionEntries.slice(-2), entry];
  renderCaptions();
  window.setTimeout(() => {
    captionEntries = captionEntries.filter((item) => item.id !== entry.id);
    renderCaptions();
  }, 5200);
}
function applySettings() {
  const settings = game.state.settings;
  document.body.classList.toggle('high-contrast', settings.highContrast);
  document.body.classList.toggle('text-large', settings.largeText);
  document.body.classList.toggle('reduced-motion', settings.reducedMotion);
  if (!settings.subtitles) clearCaptions();
}
function reset() {
  swim.reset();
  rodPointer = undefined;
  held = false;
  keys.clear();
  if (document.pointerLockElement) document.exitPointerLock();
}
function refreshHud() {
  hudDirty = false;
  if (!playing || game.state.scene === 'hub' || shown !== game.state.scene) return;
  ui.innerHTML = hud(game.state.scene === 'dive', game.state.settings);
  if (game.state.scene === 'dive') mouse();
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
function paintModal() {
  modal.innerHTML = page ? dialog(page, game.state.settings, remapping) : '';
  ui.inert = !!page;
  if (page) {
    const target =
      (remapping
        ? modal.querySelector<HTMLElement>('.keybind.capturing')
        : modal.querySelector<HTMLElement>(
            '.dialog select, .dialog input, .dialog .keybind, .dialog .choice',
          )) ?? modal.querySelector<HTMLElement>('button');
    target?.focus();
  }
}
function popup(next?: Page) {
  page = next;
  remapping = null;
  if (page) reset();
  paintModal();
  if (!page) {
    if (hudDirty) refreshHud();
    mouse();
  }
  previous = performance.now();
}
function back() {
  remapping = null;
  if (page === 'remap') {
    popup('controls');
    return;
  }
  popup(playing && page !== 'pause' ? 'pause' : undefined);
}
function pause() {
  if (page || !playing) return;
  game.save();
  popup('pause');
}
function show() {
  reset();
  applySettings();
  toast('');
  catchFeedback.clear();
  if (!playing) {
    shown = '';
    document.body.classList.remove('hub-active');
    ui.innerHTML = title(game.hasSave(), game.state.settings.masterVolume);
    return;
  }
  shown = game.state.scene;
  hudDirty = false;
  document.body.classList.toggle('hub-active', shown === 'hub');
  if (shown === 'hub') {
    hub = new Hub(ui, game, events, pause);
    hub.render();
  } else {
    if (tripProgress?.trip !== game.state.trip) {
      tripProgress = {
        trip: game.state.trip,
        xp: game.state.xp,
        stockSize: game.state.inventory.length,
        resumed: game.state.expedition!.clock > 0 || game.state.expedition!.haul.length > 0,
      };
    }
    const player = game.state.expedition!.player;
    yaw = player.yaw;
    pitch = player.pitch;
    ui.innerHTML = hud(shown === 'dive', game.state.settings);
    if (shown === 'dive') mouse();
  }
  previous = performance.now();
}
function events() {
  const queue = game.takeEvents();
  if (playing && shown !== game.state.scene) {
    show();
    clearCaptions();
    if (game.state.scene === 'hub' && tripProgress) {
      showExpeditionRecap(ui, {
        rescue: queue.find((event) => event.type === 'rescue')?.message,
        xp: game.state.xp - tripProgress.xp,
        resumed: tripProgress.resumed,
        ready: ORDERS.filter((order) => !orderReason(game.state, order.id)).length,
        catchBatch: game.state.inventory.slice(tripProgress.stockSize).map((record) => ({
          record,
          value: game.saleValue(record.id),
        })),
      });
      tripProgress = undefined;
    }
  }
  let capturePlayed = false;
  for (const event of queue) {
    if (event.type !== 'catch' || !capturePlayed) audio.play(event.type, event.weapon ?? event.record?.method);
    if (event.type === 'catch') capturePlayed = true;
    world?.event(event);
    pushCaption(event);
  }
  if (shown === 'boat' || shown === 'dive') {
    const catches = queue.flatMap((event) => (event.record ? [event.record] : []));
    if (catches.length) catchFeedback.show(catches, shown);
  }
  const highlight =
    queue.find((e) => ['unlock', 'boss'].includes(e.type)) ??
    queue.find((e) => ['cook', 'research'].includes(e.type)) ??
    queue.find(
      (e) =>
        ![
          'scene',
          'catch',
          'rescue',
          'hook',
          'cast',
          'bite',
          'shot',
          'upgrade',
          'sale',
          'order',
          'notice',
        ].includes(e.type) && e.message,
    );
  if (highlight?.message) {
    toast(highlight.message, highlight.type === 'boss' ? 5500 : 2400);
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
    tripProgress = undefined;
    const result = game.newGame();
    if (!result.ok) window.setTimeout(() => toast(pt.unavailable), 0);
  }
  playing = true;
  page = undefined;
  remapping = null;
  modal.replaceChildren();
  ui.inert = false;
  clearCaptions();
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
    case 'remap':
    case 'credits':
      popup(action);
      break;
    case 'resetBindings':
      game.updateSettings({ bindings: { ...DEFAULT_BINDINGS } });
      remapping = null;
      hudDirty = true;
      paintModal();
      toast('Controles restaurados.');
      break;
    case 'rod-target':
      act(game.cycleRodTarget());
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
  if (input.id === 'highContrast' && input instanceof HTMLInputElement)
    settings.highContrast = input.checked;
  if (input.id === 'largeText' && input instanceof HTMLInputElement)
    settings.largeText = input.checked;
  if (input.id === 'subtitles' && input instanceof HTMLInputElement)
    settings.subtitles = input.checked;
  applySettings();
  if (game.hasSave()) game.save();
  if (!playing) show();
});
on('click', (e) => {
  const target = (e.target as HTMLElement).closest('button');
  if (!target) return;
  audio.unlock(game.state.settings.masterVolume);
  audio.play('ui');
  if (target.dataset.bind) {
    if (isControlAction(target.dataset.bind)) {
      remapping = target.dataset.bind;
      paintModal();
    }
    return;
  }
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
  if (remapping) {
    if (e.key === 'Tab') return;
    e.preventDefault();
    if (e.code === 'Escape') {
      remapping = null;
      paintModal();
      return;
    }
    if (e.repeat || !e.code || /^F\d+$/.test(e.code)) return;
    const action = remapping;
    game.state.settings.bindings[action] = e.code;
    remapping = null;
    hudDirty = true;
    game.save();
    paintModal();
    const duplicate = CONTROL_ACTIONS.find(
      (other) => other !== action && game.state.settings.bindings[other] === e.code,
    );
    toast(
      duplicate
        ? pt.keyConflict(keyName(e.code), pt.keyActions[duplicate])
        : pt.keyUpdated(pt.keyActions[action], keyName(e.code)),
    );
    return;
  }
  if (page && e.key === 'Tab') {
    const focusables = [
      ...modal.querySelectorAll<HTMLElement>(
        'button:not([disabled]), select, input, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((element) => element.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0],
      last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    } else if (!modal.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
    return;
  }
  if (e.code === 'Escape' || (playing && !page && isCode(e.code, 'pause'))) {
    if (!e.repeat) {
      if (page) back();
      else pause();
    }
    return;
  }
  if (page || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!playing) {
    if (e.code === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
      audio.unlock(game.state.settings.masterVolume);
      start(!game.hasSave());
    }
    return;
  }
  if (shown === 'hub') return;
  if (e.code === 'Space' || isCode(e.code, 'rod') || isCode(e.code, 'up')) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (shown === 'boat') {
    if (isCode(e.code, 'interact')) act(game.startDive());
    else if (isCode(e.code, 'port')) act(game.returnToHub());
    else if (isCode(e.code, 'rod')) act(game.rodAction());
    else if (isCode(e.code, 'weapon') && game.state.equipment.rod>1) act(game.cycleRodTarget());
  } else {
    if (isCode(e.code, 'interact')) act(game.surface());
    if (isCode(e.code, 'weapon')) act(game.switchWeapon());
    if (isCode(e.code, 'dodge')) act(game.dodge());
    if (isCode(e.code, 'lure')) act(game.distract());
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
const down = (action: ControlAction) => keys.has(bind(action));
function loop(now: number) {
  const dt = clamp((now - previous) / 1000, 0, 0.25);
  previous = now;
  if (playing && !page && world) {
    const look = dt * 1.64;
    yaw += (pressed('ArrowLeft') - pressed('ArrowRight')) * look;
    pitch = clamp(pitch + (pressed('ArrowUp') - pressed('ArrowDown')) * look, -1.42, 1.42);
    const sprintKey = bind('sprint');
    const sprint =
      down('sprint') ||
      (['ShiftLeft', 'ShiftRight'].includes(sprintKey) &&
        (keys.has('ShiftLeft') || keys.has('ShiftRight')));
    const reel = held || down('rod');
    game.tick(dt, {
      yaw,
      pitch,
      forward: swim.forward + Number(down('forward')) - Number(down('back')),
      strafe: swim.strafe + Number(down('right')) - Number(down('left')),
      vertical: swim.vertical + Number(down('up')) - Number(down('down')),
      sprint: swim.sprint || sprint,
      reel,
    });
    events();
    world.frame(game.state, game.stats(), shown === 'hub' ? hub.tank : null, dt, reel);
    if (shown !== 'hub') updateHud(game, world, reel);
    audio.tick(shown === 'dive', shown === 'boat' ? game.state.expedition?.rod : undefined, reel);
  }
  frame = requestAnimationFrame(loop);
}
let frame = requestAnimationFrame(loop);
applySettings();
show();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    abort.abort();
    cancelAnimationFrame(frame);
    catchFeedback.destroy();
    world?.destroy();
  });
