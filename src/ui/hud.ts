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
import { keyName } from '../core/controls';
import type { Game } from '../core/game';
import { SPECIES } from '../core/fish';
import { distance, biomeAt, SEAFLOOR_DEPTH, SHELTERS } from '../core/world';
import { giantOf, guideText, isGiant } from '../data/big-catches';
import { BOSSES } from '../data/bosses';
import { BAITS, WEATHER, BIOMES } from '../data/progression';
import type { ControlAction, Settings } from '../core/types';
import type { World } from '../render/renderer';
import { icon, small } from './menu';
import './hud.css';

const nodes = new Map<string, HTMLElement>();
let surfaceButton: HTMLButtonElement | null = null;
const key = (s: string) => `<kbd>${s}</kbd>`;
const meter = (id: string, name: string, node: IconNode) =>
  `<div class="gauge ${id}">${icon(node)}<span>${name}</span><b id="${id}Num"></b><div class="track"><i id="${id}"></i></div></div>`;
const hint = (k: string, text: string) => key(k) + text;
function el(id: string): HTMLElement {
  let node = nodes.get(id);
  if (!node || !node.isConnected) {
    node = document.getElementById(id)!;
    if (node) nodes.set(id, node);
  }
  return node!;
}
function set(id: string, value: string) {
  const node = el(id);
  if (node && node.textContent !== value) node.textContent = value;
}
function bar(id: string, p: number) {
  const node = el(id);
  if (node) node.style.width = Math.max(0, Math.min(1, p)) * 100 + '%';
}
export function hud(dive: boolean, settings: Settings) {
  const k = (action: ControlAction) => keyName(settings.bindings[action]);
  const move = [k('forward'), k('left'), k('back'), k('right')].join('');
  const top = `<div class="hud-row topline"><div class="glass area">${icon(dive ? Waves : Ship)}<div><strong id="area"></strong><div class="subtitle" id="weather"></div></div></div>
 <div class="hud-row"> <div class="glass pill">${icon(Backpack)}<span id="bag"></span></div><div class="glass pill">${icon(Clock3)}<span id="clock"></span></div>${small('pause', t.pause, Pause)}</div></div>`;
  const boat = `<div class="fishing glass">
 <div class="bait">${icon(Fish)}<span id="bait"></span></div>
 <div id="tug" hidden><div class="gauge">${t.tension}<div class="track tension"><i id="safe"></i><b id="needle"></b></div></div>
 <div class="gauge">${t.progress}<div class="track"><i id="progress"></i></div></div></div>
 <p id="rodHint"></p><button id="rod" class="gold" data-act="rod">${icon(FishingRod)}<span id="rodLabel"></span>${key(k('rod'))}</button></div>
 <div class="hud-row routes"><button data-act="dive">${icon(Waves)}${hint(k('interact'), t.dive)}</button><button data-act="port">${icon(Anchor)}${hint(k('port'), t.port)}</button></div>`;
  const swim = `<div class="glass vitals">${meter('air', t.air, Wind)}${meter('hp', t.health, Heart)}${meter('energy', t.stamina, Zap)}</div>
 <div id="crosshair"></div><div id="lock" hidden><span></span></div><div id="shelter" hidden></div><div id="signal" hidden></div>
 <div id="boss" hidden><div class="boss-head"><strong id="bossName"></strong><span id="bossPhase"></span></div><div class="track boss-track"><i id="bossHp"></i></div></div>
 <div id="threat"></div><div id="instruction"></div>
 <div class="glass kit"><div>${key(k('weapon'))}<strong id="weapon"></strong><b id="reload"></b></div><div>${hint(k('dodge'), t.dodge)}<b id="dodge"></b></div><div>${hint(k('lure'), t.lure)}<b id="lure"></b></div></div>
 <div class="glass guide">${hint(move, t.move)}${hint(k('sprint'), t.boost)}${hint(k('up'), t.up)}${hint(k('down'), t.down)}${hint(k('interact'), t.surface)}</div>`;
  return `<div class="hud ${dive ? 'diving' : ''}" data-testid="hud">${top}${dive ? swim + touchPad() : boat}</div>`;
}
export function updateHud(game: Game, world: World) {
  const exp = game.state.expedition!;
  const p = exp.player,
    stats = game.stats(),
    depth = -p.position.y,
    bindings = game.state.settings.bindings;
  const k = (action: ControlAction) => keyName(bindings[action]);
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
  set(
    'bag',
    `${exp.haul.length} · ${stats.haulWeight.toFixed(1)} / ${stats.capacity} kg${exp.haul.some(isGiant) ? ' · Boia 1/1' : ''}`,
  );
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
    ['hp', p.health / stats.maxHealth],
    ['energy', p.stamina / stats.maxStamina],
  ] as const) {
    bar(id, pct);
    set(id + 'Num', Math.ceil(Math.max(0, pct) * 100) + '%');
  }
  const ready = (sec: number) => (sec > 0 ? sec.toFixed(1) + 's' : t.ready);
  set(
    'weapon',
    t[p.weapon] + ' · ' + (p.weapon === 'harpoon' ? stats.harpoonRange : stats.netRange) + ' m',
  );
  set('reload', ready(p.cooldown));
  const reticle = el('crosshair');
  if (reticle.dataset.tool !== p.weapon) reticle.dataset.tool = p.weapon;
  reticle.style.setProperty(
    '--charge',
    Math.max(0, 1 - p.cooldown / (p.weapon === 'net' ? 1.65 : 1.03)) + 'turn',
  );
  set('dodge', ready(p.dodgeCooldown));
  set('lure', ready(p.distractionCooldown));
  if (touchMode()) {
    set('tool', t[p.weapon] + ' ⇄');
    set('cool', p.cooldown > 0 ? ready(p.cooldown) : '');
    set('evade', p.dodgeCooldown > 0 ? ready(p.dodgeCooldown) : t.dodge);
    set('decoy', p.distractionCooldown > 0 ? ready(p.distractionCooldown) : t.lure);
    if (!surfaceButton || !surfaceButton.isConnected)
      surfaceButton = document.querySelector<HTMLButtonElement>('[data-touch="surface"]');
    if (surfaceButton) surfaceButton.hidden = depth > 2.4;
  }
  const activeBoss = exp.bosses?.find(
    (boss) => boss.phase !== 'defeated' && boss.phase !== 'patrol' && boss.phase !== 'retreat',
  );
  const bossBox = el('boss');
  if (bossBox) {
    bossBox.hidden = !activeBoss;
    if (activeBoss) {
      const definition = BOSSES[activeBoss.bossId];
      set('bossName', definition.name);
      set(
        'bossPhase',
        t.bossPhases[activeBoss.phase] + (activeBoss.enraged ? ' · ' + t.bossEnraged : ''),
      );
      bar('bossHp', activeBoss.health / activeBoss.maxHealth);
      bossBox.classList.toggle('enraged', activeBoss.enraged);
    }
  }
  const threat = exp.predators.find((f) => ['detect', 'windup', 'chase', 'bite'].includes(f.phase));
  const bossThreat = exp.bosses?.find(
    (boss) =>
      (boss.phase === 'windup' || boss.phase === 'charge') &&
      distance(boss.position, p.position) < 28,
  );
  const aim = game.target();
  let giantCue = '';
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
    const aimName =
      'speciesId' in aim
        ? SPECIES[aim.speciesId].name
        : 'bossId' in aim
          ? BOSSES[aim.bossId].name
          : t.predators[aim.kind];
    label.textContent = aimName + ' · ' + distance(p.position, aim.position).toFixed(1) + ' m';
    if (!('speciesId' in aim)) {
      const hint = game.giantHint(aim);
      const equip = touchMode() ? 'Toque no equipamento' : `[${k('weapon')}] Trocar`;
      giantCue =
        p.weapon === 'net'
          ? hint
          : game.state.equipment.net >= giantOf(aim).tier
            ? `${equip} para a rede`
            : hint;
    }
    lock.classList.toggle('ready-giant', giantCue === guideText.ready);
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
    bossThreat
      ? t.bossDanger(BOSSES[bossThreat.bossId].name) + (touchMode() ? '' : ` [${k('dodge')}]`)
      : threat
        ? t.predators[threat.kind] +
          ' · ' +
          (threat.phase === 'detect' ? t.danger : t.attack) +
          (touchMode() ? '' : ` [${k('dodge')}]`)
        : p.air < stats.maxAir * 0.24
          ? touchMode()
            ? 'Pouco ar! Segure a seta para cima.'
            : t.lowAir(k('up'))
          : '',
  );
  set(
    'instruction',
    giantCue ||
      (p.concealed
        ? t.hidden
        : stats.maxDepth < SEAFLOOR_DEPTH && depth > stats.maxDepth - 0.8
          ? t.limit
          : exp.clock - Number((el('instruction').dataset.start ??= String(exp.clock))) < 7
            ? touchMode()
              ? 'Arraste para mirar · Toque no alvo para capturar'
              : t.firstDive
            : !touchMode() && depth <= 2.4
              ? `[${k('interact')}] ` + t.surface
              : ''),
  );
}
