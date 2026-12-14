import type { Game } from '../core/game';
import { licenseRequirements, nextDiveLicense } from '../core/economy';
import type { ActionResult, BaitId, CatchRecord, EquipmentId, FacilityId } from '../core/types';
import { BIOME_ORDER } from '../core/world';
import { species } from '../data/species';
import { EQUIPMENT, FACILITIES, BAITS, ORDERS, WEATHER, BIOMES } from '../data/progression';
import { HUB_TEXT as t } from '../data/hubText';
import { pt } from '../data/pt';
import { icon } from './menu';
import {
  ArrowRight,
  BadgeCheck,
  CloudRain,
  Compass,
  Fish,
  LockKeyhole,
  Moon,
  Pause,
  Shell,
  Sun,
} from 'lucide';
import logo from './fishe.png';
import './hub.css';

type Tab = keyof typeof t.tabs;
const entries = <T extends Record<string, unknown>>(data: T) =>
  Object.entries(data) as [keyof T & string, T[keyof T]][];
const cash = (n: number) => `${icon(Shell)} ${n}`;
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;')
    .replaceAll('>', '&gt;');
const btn = (label: string, action: string, id = '', disabled = false, active = false) =>
  `<button data-action="${action}" data-id="${escape(id)}" ${disabled ? 'disabled' : ''} class="${active ? 'active' : ''}">${label}</button>`;
function row(title: string, body: string, actions = '', caption = '') {
  return `<article><div>${caption ? `<small>${caption}</small>` : ''}<strong>${title}</strong><p>${body}</p></div>${actions ? `<aside>${actions}</aside>` : ''}</article>`;
}
const dimensions = (fish: CatchRecord) => `${fish.length} cm · ${fish.weight.toFixed(2)} kg`;
export class Hub {
  private tab: Tab = 'orders';
  private biome = -1;
  private message = '';
  private departure: 'day' | 'night' = 'day';
  constructor(
    private root: HTMLElement,
    private game: Game,
    private onChange: () => void,
    private onPause: () => void,
  ) {}
  get tank(): string[] | null {
    return this.tab === 'aquarium' ? this.game.state.aquarium.map((f) => f.speciesId) : null;
  }
  private action(fn: () => ActionResult) {
    const result = fn();
    this.message = result.message;
    this.onChange();
    if (this.game.state.scene === 'hub') this.render();
  }
  private list() {
    const s = this.game.state;
    const name = (id: string) => species.find((f) => f.id === id)?.name ?? '—';
    switch (this.tab) {
      case 'orders':
        return ORDERS.map((o) => {
          const state = s.orders[o.id],
            done = state.completed,
            count = Math.min(this.game.orderMatches(o.id).length, o.count);
          return row(
            o.title,
            o.description,
            btn(
              done ? t.completed : t.deliver + ' · ' + count + '/' + o.count,
              'order',
              o.id,
              done || count < o.count,
              !done && count === o.count,
            ),
            `${o.npc} &nbsp; · &nbsp; ${cash(o.reward)} &nbsp; +${o.xp} XP ${done ? '' : ' · ' + t.by + ' ' + state.deadline}`,
          );
        }).join('');
      case 'inventory':
        return !s.inventory.length
          ? t.emptyStock
          : btn(
              t.sellAll +
                ' · ' +
                cash(s.inventory.reduce((n, f) => n + this.game.saleValue(f.id), 0)),
              'sellAll',
            ) +
              s.inventory
                .map((f) =>
                  row(
                    name(f.speciesId),
                    dimensions(f) + ' · ' + t.tool[f.method],
                    btn(t.sold + ' ' + cash(this.game.saleValue(f.id)), 'sell', f.id) +
                      btn(t.exhibit, 'exhibit', f.id),
                    pt.levels[f.rarity],
                  ),
                )
                .join('');
      case 'aquarium':
        return (
          `<div class="hub-tag">${s.aquarium.length} / ${s.facilities.aquarium ? 10 : 3} ${t.inTank}</div>` +
          (s.aquarium
            .map((f) => row(name(f.speciesId), dimensions(f), btn(t.remove, 'remove', f.id)))
            .join('') || t.emptyTank)
        );
      case 'catalog':
        return (
          `<select id="biomeFilter" aria-label="Filtrar por bioma">
          <option value="-1">Todos os biomas · ${species.filter((f) => s.catalog[f.id]).length}/${species.length}</option>
          ${BIOME_ORDER.map((id, i) => {
            const local = species.filter((f) => f.biome === i);
            return `<option value="${i}" ${i === this.biome ? 'selected' : ''}>${BIOMES[id].name} · ${local.filter((f) => s.catalog[f.id]).length}/${local.length}</option>`;
          }).join('')}</select>` +
          species
            .filter((f) => this.biome < 0 || f.biome === this.biome)
            .map((f) => {
              const entry = s.catalog[f.id],
                last = entry?.lastCatch;
              const region = BIOMES[BIOME_ORDER[f.biome]];
              const caption = `${region.name} · ${f.depth.join('–')} m · ${pt.levels[f.rarity]}`;
              const hint =
                f.hint +
                (f.rarity > 1
                  ? ' ' +
                    t.bait +
                    ' · ' +
                    f.bait.map((i) => Object.values(BAITS)[i].name).join(' / ')
                  : '');
              const gift = entry && f.special ? '<br>' + f.special.reward : '';
              const info = entry
                ? `${f.description}<br>${entry.count} ${t.caught} · ${t.record} ${entry.maxLength} cm / ${entry.maxWeight} kg<br>${t.last} · ${dimensions(last)} · ${BIOMES[last.biome].name} · ${last.depth} m · ${last.hour}h · ${WEATHER[last.weather]} · ${BAITS[last.bait].name} · ${t.tool[last.method]}`
                : '';
              return row(
                entry ? f.name : t.unknown,
                (info ? info + gift + '<br>' : '') + hint,
                '',
                caption,
              );
            })
            .join('')
        );
      case 'workshop':
        return (
          `<div class="hub-tag">${t.equipment}</div>` +
          entries(EQUIPMENT)
            .map(([id, e]) => {
              const tier = s.equipment[id],
                cost = e.costs[tier - 1];
              return row(
                e.name + ' · ' + ['I', 'II', 'III'][tier - 1],
                e.description + ' ' + e.tiers[tier - 1] + (tier < 3 ? ' → ' + e.tiers[tier] : ''),
                btn(cost ? t.upgrade + ' ' + cash(cost) : t.max, 'equipment', id, !cost),
              );
            })
            .join('') +
          `<div class="hub-tag">${t.facility}</div>` +
          entries(FACILITIES)
            .map(([id, f]) =>
              row(
                f.name,
                f.effect,
                btn(
                  s.facilities[id] ? t.installed : t.install + ' ' + cash(f.cost),
                  'facility',
                  id,
                  !!s.facilities[id],
                ),
              ),
            )
            .join('')
        );
    }
  }
  render(reset = false) {
    const scroll = reset ? 0 : (this.root.querySelector('.hub-content')?.scrollTop ?? 0);
    const s = this.game.state,
      stats = this.game.stats();
    const next = nextDiveLicense(s);
    const progress =
      `${icon(BadgeCheck)} ${t.license(Math.round(stats.maxDepth))}` +
      (next
        ? ` ${icon(LockKeyhole)} ${BIOMES[next.biome].name} · ${licenseRequirements(s, next)
            .map(
              ({ label, met }) =>
                `<span class="${met ? 'met' : ''}">${met ? '✓' : '○'} ${label}</span>`,
            )
            .join(' ')}`
        : '');
    this.root.innerHTML = `<div class="hub">
    <header class="hub-top"><div class="hub-brand"><img src="${logo}" alt="${pt.title}"></div>
     <div class="hub-stats">
      <div>${icon(s.forecast === 'clear' ? Sun : CloudRain)} ${WEATHER[s.forecast]}</div>
      <div>${icon(Compass)} ${t.level} ${stats.level} · ${s.xp} XP</div>
      <div>${cash(s.coins)} ${t.coins}</div>
      <button data-action="pause" title="${t.pause}" aria-label="${t.pause}">${icon(Pause)}</button>
     </div></header>
    <section class="hub-panel" data-section="${this.tab}">
     <div class="hub-tag">${t.harbor} &nbsp; / &nbsp; ${t.trip} ${String(s.trip + 1).padStart(2, '0')}</div>
     <h1>${t.title}</h1>
     <div class="hub-license">${progress}</div>
     <nav aria-label="Estação">${entries(t.tabs)
       .map(
         ([id, label]) =>
           `<button aria-pressed="${this.tab === id}" data-tab="${id}" class="${id === this.tab ? 'active' : ''}">${label}</button>`,
       )
       .join('')}</nav>
     <div class="hub-content">${this.list()}</div>
     <div class="hub-tip">${escape(this.message || t.tips[this.tab])}</div>
     <div class="hub-departure">
      <label>${icon(Fish)} ${t.bait}
       <select id="baitChoice">${entries(BAITS)
         .map(
           ([id, b]) =>
             `<option title="${b.description}" value="${id}" ${s.bait === id ? 'selected' : ''}>${b.name}</option>`,
         )
         .join('')}</select></label>
      <div>${btn(icon(Sun) + t.day, 'day', '', false, this.departure === 'day')}${btn(icon(Moon) + t.night, 'night', '', false, this.departure === 'night')}</div>
     </div>
     <button data-action="start" class="primary">${t.start} ${icon(ArrowRight)}</button>
    </section></div>`;
    this.root.querySelector('.hub-content')!.scrollTop = scroll;
    const nav = this.root.querySelector('nav')!;
    const active = nav.querySelector<HTMLElement>('.active')!;
    nav.scrollLeft =
      active.offsetLeft - nav.offsetLeft - (nav.clientWidth - active.clientWidth) / 2;
    const filter = this.root.querySelector<HTMLSelectElement>('#biomeFilter');
    if (filter)
      filter.onchange = () => {
        this.biome = Number(filter.value);
        this.render(true);
      };
    const select = this.root.querySelector<HTMLSelectElement>('#baitChoice')!;
    select.onchange = () => this.action(() => this.game.selectBait(select.value as BaitId));
    this.root.querySelectorAll('button').forEach(
      (el) =>
        (el.onclick = () => {
          if (el.dataset.tab) {
            this.tab = el.dataset.tab as Tab;
            this.message = '';
            this.render(true);
            return;
          }
          const id = el.dataset.id ?? '';
          switch (el.dataset.action) {
            case 'pause':
              this.onPause();
              break;
            case 'day':
            case 'night':
              this.departure = el.dataset.action;
              this.render();
              break;
            case 'start':
              this.action(() => this.game.startExpedition(this.departure));
              break;
            case 'sellAll':
              this.action(() => this.game.sellAll());
              break;
            case 'sell':
              this.action(() => this.game.sell(id));
              break;
            case 'exhibit':
              this.action(() => this.game.exhibit(id));
              break;
            case 'remove':
              this.action(() => this.game.removeExhibit(id));
              break;
            case 'order':
              this.action(() => this.game.fulfillOrder(id));
              break;
            case 'equipment':
              this.action(() => this.game.buyEquipment(id as EquipmentId));
              break;
            case 'facility':
              this.action(() => this.game.buyFacility(id as FacilityId));
              break;
          }
        }),
    );
  }
}
