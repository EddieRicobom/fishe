import {
  Anchor,
  Backpack,
  Clock3,
  Fish,
  FishingRod,
  Heart,
  Pause,
  Ship,
  Waves,
  Wind,
  Zap,
  type IconNode,
} from 'lucide';
import { touchMode, touchPad } from './touch';
import { pt as t } from '../data/pt';
import type { Game } from '../core/game';
import { SPECIES } from '../core/fish';
import { distance, biomeAt, SEAFLOOR_DEPTH, SHELTERS } from '../core/world';
import { BAITS, WEATHER, BIOMES } from '../data/progression';
import type { World } from '../render/renderer';
import { icon, small } from './menu';
import './hud.css';

const key = (s: string) => `<kbd>${s}</kbd>`;
const meter = (id: string, name: string, node: IconNode) =>
  `<div class="gauge ${id}">${icon(node)}<span>${name}</span><b id="${id}Num"></b><div class="track"><i id="${id}"></i></div></div>`;
const hint = (k: string, text: string) => key(k) + text;
const el = (id: string) => document.getElementById(id)!;
function set(id: string, value: string) {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}
function bar(id: string, p: number) {
  el(id).style.width = p * 100 + '%';
}
export function hud(dive: boolean) {
  const top = `<div class="hud-row topline"><div class="glass area">${icon(dive ? Waves : Ship)}<div><strong id="area"></strong><div class="subtitle" id="weather"></div></div></div>
 <div class="hud-row"> <div class="glass pill">${icon(Backpack)}<span id="bag"></span></div><div class="glass pill">${icon(Clock3)}<span id="clock"></span></div>${small('pause', t.pause, Pause)}</div></div>`;
  const boat = `<div class="fishing glass">
 <div class="bait">${icon(Fish)}<span id="bait"></span></div>
 <div id="tug" hidden><div class="gauge">${t.tension}<div class="track tension"><i id="safe"></i><b id="needle"></b></div></div>
 <div class="gauge">${t.progress}<div class="track"><i id="progress"></i></div></div></div>
 <p id="rodHint"></p><button id="rod" class="gold" data-act="rod">${icon(FishingRod)}<span id="rodLabel"></span>${key('Espaço')}</button></div>
 <div class="hud-row routes"><button data-act="dive">${icon(Waves)}${hint('E', t.dive)}</button><button data-act="port">${icon(Anchor)}${hint('V', t.port)}</button></div>`;
  const swim = `<div class="glass vitals">${meter('air', t.air, Wind)}${meter('hp', t.health, Heart)}${meter('energy', t.stamina, Zap)}</div>
 <div id="crosshair"></div><div id="lock" hidden><span></span></div><div id="shelter" hidden></div><div id="signal" hidden></div>
 <div id="threat"></div><div id="instruction"></div>
 <div class="glass kit"><div>${key('Q')}<strong id="weapon"></strong><b id="reload"></b></div><div>${hint('R', t.dodge)}<b id="dodge"></b></div><div>${hint('F', t.lure)}<b id="lure"></b></div></div>
 <div class="glass guide">${hint('WASD', t.move)}${hint('Shift', t.boost)}${hint('Espaço', t.up)}${hint('C', t.down)}${hint('E', t.surface)}</div>`;
  return `<div class="hud ${dive ? 'diving' : ''}" data-testid="hud">${top}${dive ? swim + touchPad() : boat}</div>`;
}
export function updateHud(game: Game, world: World) {
  const exp = game.state.expedition!;
  const p = exp.player,
    stats = game.stats(),
    depth = -p.position.y;
  const diving = game.state.scene === 'dive';
  set('area', diving ? `${BIOMES[biomeAt(depth)].name} · ${depth.toFixed(1)} m` : t.boat);
  set('weather', WEATHER[exp.weather]);
  set(
    'clock',
    Math.floor(exp.hour).toString().padStart(2, '0') +
      ':' +
      Math.floor((exp.hour % 1) * 60)
        .toString()
        .padStart(2, '0'),
  );
  set('bag', `${exp.haul.length} · ${stats.haulWeight.toFixed(1)} / ${stats.capacity} kg`);
  if (!diving) {
    const rod = exp.rod;
    const [label, desc] = t.rod[rod.phase];
    set('bait', BAITS[exp.bait].name);
    set('rodLabel', label);
    set(
      'rodHint',
      rod.result
        ? `${SPECIES[rod.result.speciesId].name} · ${rod.result.length} cm · ${rod.result.weight} kg`
        : touchMode() && rod.phase === 'idle'
          ? 'Toque para lançar. Aguarde a mordida.'
          : touchMode() && rod.phase === 'bite'
            ? 'Toque agora!'
            : desc,
    );
    el('rod').dataset.phase = rod.phase;
    el('tug').hidden = rod.phase !== 'reeling';
    el('needle').style.left = rod.tension * 100 + '%';
    el('safe').style.left = rod.targetMin * 100 + '%';
    bar('safe', rod.targetMax - rod.targetMin);
    bar('progress', rod.progress);
    return;
  }
  for (const [id, pct] of [
    ['air', p.air / stats.maxAir],
    ['hp', p.health / 100],
    ['energy', p.stamina / 100],
  ] as const) {
    bar(id, pct);
    set(id + 'Num', Math.ceil(pct * 100) + '%');
  }
  const ready = (sec: number) => (sec > 0 ? sec.toFixed(1) + 's' : t.ready);
  set(
    'weapon',
    t[p.weapon] + ' · ' + (p.weapon === 'harpoon' ? stats.harpoonRange : stats.netRange) + ' m',
  );
  set('reload', ready(p.cooldown));
  set('dodge', ready(p.dodgeCooldown));
  set('lure', ready(p.distractionCooldown));
  if (touchMode()) {
    set('tool', t[p.weapon] + ' ⇄');
    set('cool', p.cooldown > 0 ? ready(p.cooldown) : '');
    set('evade', p.dodgeCooldown > 0 ? ready(p.dodgeCooldown) : t.dodge);
    set('decoy', p.distractionCooldown > 0 ? ready(p.distractionCooldown) : t.lure);
    document.querySelector<HTMLButtonElement>('[data-touch="surface"]')!.hidden = depth > 2.4;
  }
  const threat = exp.predators.find((f) => ['detect', 'windup', 'chase', 'bite'].includes(f.phase));
  const aim = game.target();
  const lock = el('lock');
  lock.hidden = true;
  if (aim) {
    const screen = world.screen(aim.position);
    lock.hidden = !screen.inView;
    lock.style.left = screen.x + '%';
    lock.style.top = screen.y + '%';
    const label = lock.querySelector('span')!;
    // Keep the reticle on the fish, sliding only its caption near screen edges.
    const x = (innerWidth * screen.x) / 100;
    const margin = Math.min(120, innerWidth * 0.4);
    label.style.left = `calc(50% + ${Math.max(margin, Math.min(innerWidth - margin, x)) - x}px)`;
    label.textContent =
      ('speciesId' in aim ? SPECIES[aim.speciesId].name : t.predators[aim.kind]) +
      ' · ' +
      distance(p.position, aim.position).toFixed(1) +
      ' m';
    lock.classList.toggle('loading', p.cooldown > 0);
  }
  const mark = (id: string, pos?: typeof p.position) => {
    const elem = el(id);
    elem.hidden = true;
    if (!pos) return;
    const screen = world.screen(pos);
    elem.hidden = !screen.inView;
    elem.style.left = `clamp(61px, ${screen.x}%, calc(100% - 61px))`;
    elem.style.top = screen.y + '%';
    set(
      id,
      (id === 'signal' ? t.signal : t.hide) + ' · ' + Math.round(distance(pos, p.position)) + ' m',
    );
  };
  mark(
    'shelter',
    SHELTERS.find(
      (f) =>
        distance(p.position, f.position) < 17 && !p.concealed && world.screen(f.position).inView,
    )?.position,
  );
  mark(
    'signal',
    exp.fish.find(
      (f) =>
        SPECIES[f.speciesId].rarity >= 3 &&
        f !== aim &&
        distance(f.position, p.position) < stats.lamp + 8 &&
        world.screen(f.position).inView,
    )?.position,
  );
  set(
    'threat',
    threat
      ? t.predators[threat.kind] +
          ' · ' +
          (threat.phase === 'detect' ? t.danger : t.attack) +
          (touchMode() ? '' : ' [R]')
      : p.air < stats.maxAir * 0.24
        ? touchMode()
          ? 'Pouco ar! Segure a seta para cima.'
          : t.low
        : '',
  );
  set(
    'instruction',
    p.concealed
      ? t.hidden
      : stats.maxDepth < SEAFLOOR_DEPTH && depth > stats.maxDepth - 0.8
        ? t.limit
        : exp.clock - Number((el('instruction').dataset.start ??= String(exp.clock))) < 7
          ? touchMode()
            ? 'Arraste para mirar · Toque no alvo para capturar'
            : t.firstDive
          : !touchMode() && depth <= 2.4
            ? '[E] ' + t.surface
            : '',
  );
}
