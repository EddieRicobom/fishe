import type { Game } from '../core/game';
import {
  aquariumCapacity,
  aquariumIncome,
  discoveries,
  facilityCost,
  facilityReason,
  facilityMaxLevel,
  licenseRequirements,
  nextDiveLicense,
  orderReason,
  orderUnlocked,
  recipeReason,
  researchReason,
  researchRequirements,
  tierName,
  upgradeReason,
} from '../core/economy';
import type {
  ActionResult,
  BaitId,
  CatchRecord,
  EquipmentId,
  FacilityId,
  RecipeId,
  ResearchId,
} from '../core/types';
import { giants, catchName, guideText, isGiant } from '../data/big-catches';
import './giants.css';
import { BOSSES } from '../data/bosses';
import { BIOME_ORDER } from '../core/world';
import { species } from '../data/species';
import {
  AQUARIUM_CARE_LIMIT,
  AQUARIUM_FEED_COST,
  BAITS,
  BIOMES,
  EQUIPMENT,
  FACILITIES,
  ORDERS,
  RECIPES,
  RECIPE_ORDER,
  RESEARCH_ORDER,
  RESEARCH_PROJECTS,
  WEATHER,
} from '../data/progression';
import { HUB_TEXT as t } from '../data/hubText';
import { pt } from '../data/pt';
import { icon } from './menu';
import {
  ArrowRight,
  BadgeCheck,
  ChefHat,
  CloudRain,
  Compass,
  Fish,
  FlaskConical,
  LockKeyhole,
  Moon,
  Pause,
  Shell,
  Sun,
  Utensils,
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
const requirementList = (list: { label: string; met: boolean }[]) =>
  list
    .map(
      ({ label, met }) =>
        `<span class="req ${met ? 'met' : ''}">${met ? '✓' : '○'} ${label}</span>`,
    )
    .join(' ');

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
  private giantsGuide() {
    const s = this.game.state;
    const count = giants.filter((g) => s.catalog[g.id]).length;
    return `<section class="giant-guide">
      <header><strong>Gigantes do mar</strong><b>${count} / ${giants.length}</b></header>
      <p>${guideText.instructions}</p>
      <div class="giant-grid">${giants
        .map((g, i) => {
          const entry = s.catalog[g.id];
          const canUseRod = g.tier < 5;
          const equipment =
            s.equipment.net >= g.tier
              ? 'Rede pronta'
              : canUseRod && s.equipment.rod >= g.tier
                ? 'Vara pronta'
                : (canUseRod ? 'Vara ou rede ' : 'Rede ') + tierName(g.tier);
          return `<section class="giant-file ${entry ? 'logged' : ''}">
        <div class="giant-art" style="background-position:${(i % 3) * 50}% ${i < 3 ? 0 : 100}%"></div>
        <small>${entry ? 'Registrado' : equipment}</small>
        <strong>${g.name}</strong><span>${g.habitat}</span>
        ${entry ? `<b>${entry.maxLength} cm · ${entry.maxWeight.toLocaleString('pt-BR')} kg</b>` : ''}</section>`;
        })
        .join('')}</div>
     ${btn('Ver vara e rede na oficina', 'seeNet')}</section>`;
  }
  private list() {
    const s = this.game.state;
    const name = catchName;
    switch (this.tab) {
      case 'orders':
        return ORDERS.map((o) => {
          const state = s.orders[o.id],
            done = state.completed,
            unlocked = orderUnlocked(s, o),
            blocking = o.requires
              ? ORDERS.find((entry) => entry.id === o.requires && !s.orders[entry.id]?.completed)
              : undefined,
            bossDone = !o.boss || (s.bosses[o.boss]?.defeated ?? 0) > 0,
            count = Math.min(this.game.orderMatches(o.id).length, o.count),
            reason = done ? undefined : orderReason(s, o.id),
            ready = !done && !reason;
          const label = done
            ? t.completed
            : !unlocked
              ? t.locked
              : o.boss || o.count === 0
                ? bossDone
                  ? t.deliverBoss
                  : t.bossPending
                : `${t.deliver} · ${count}/${o.count}`;
          const detail = !unlocked
            ? `<br><span class="req-miss">${t.locked}: ${escape(blocking?.title ?? '')}</span>`
            : o.boss && !bossDone
              ? `<br><span class="req-miss">${escape(BOSSES[o.boss].name)}</span>`
              : '';
          return row(
            o.title,
            o.description + detail,
            btn(label, 'order', o.id, done || !ready, ready),
            `${t.chain} ${o.step} · ${o.npc} &nbsp; · &nbsp; ${cash(o.reward)} &nbsp; +${o.xp} XP ${
              done || !unlocked ? '' : ' · ' + t.by + ' ' + state.deadline
            }`,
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
                    isGiant(f) ? 'Gigante · Transporte especial' : pt.levels[f.rarity],
                  ),
                )
                .join('');
      case 'aquarium': {
        const capacity = aquariumCapacity(s);
        const income = aquariumIncome(s);
        const care = s.aquariumCare > 0 ? t.wellFed(s.aquariumCare) : t.notFed;
        const header =
          `<div class="hub-tag">${s.aquarium.length} / ${capacity} ${t.inTank} · ${care}</div>` +
          `<div class="hub-tag subtle">${t.income(income)}</div>`;
        if (!s.facilities.aquarium) return header + `<p>${t.needAquarium}</p>`;
        const feed = s.aquarium.length
          ? `<div class="hub-actions">${btn(
              `${icon(Utensils)} ${t.feed} · ${cash(AQUARIUM_FEED_COST)}`,
              'feedAquarium',
              '',
              s.aquariumCare >= AQUARIUM_CARE_LIMIT,
            )}</div>`
          : '';
        return (
          header +
          feed +
          (s.aquarium
            .map((f) =>
              row(
                name(f.speciesId),
                `${dimensions(f)} · ${BIOMES[f.biome].name} · +${3 + f.rarity} conchas base`,
                btn(t.remove, 'remove', f.id),
                pt.levels[f.rarity],
              ),
            )
            .join('') || t.emptyTank)
        );
      }
      case 'kitchen': {
        if (!s.facilities.kitchen) return `<p>${t.needKitchen}</p>`;
        const selected = s.meal;
        const header = `<div class="hub-tag">${icon(ChefHat)} Cozinha nível ${s.facilities.kitchen} / 3 · ${
          selected ? `${t.dish}: ${escape(RECIPES[selected].name)}` : t.noDish
        }</div>`;
        return (
          header +
          RECIPE_ORDER.map((id) => {
            const recipe = RECIPES[id];
            const portions = s.dishes[id] ?? 0;
            const reason = recipeReason(s, id);
            const active = selected === id;
            const actions =
              btn(icon(Utensils) + ' ' + t.cook, 'cook', id, Boolean(reason)) +
              (portions > 0
                ? btn(
                    active ? icon(ChefHat) + ' ' + t.cancelServe : t.serve,
                    'meal',
                    id,
                    false,
                    active,
                  )
                : '');
            return row(
              recipe.name,
              `${recipe.description} <strong>${recipe.effect}</strong>${
                reason ? `<br><span class="req-miss">${reason}</span>` : ''
              }`,
              actions,
              `Cozinha nível ${recipe.kitchenLevel} · ${t.pantry(portions)}${
                active ? ' · ' + t.served : ''
              }`,
            );
          }).join('')
        );
      }
      case 'research': {
        const header = `<div class="hub-tag">${icon(FlaskConical)} ${t.researchProgress(
          discoveries(s),
        )} · ${s.facilities.research ? 'Laboratório ativo' : t.needResearch}</div>`;
        return (
          header +
          RESEARCH_ORDER.map((id) => {
            const project = RESEARCH_PROJECTS[id];
            const done = Boolean(s.research[id]);
            const reason = done ? undefined : researchReason(s, id);
            const requirements = researchRequirements(s, project);
            return row(
              project.name + (done ? ' · ' + t.done : ''),
              `${project.description} <strong>${project.effect}</strong><br>${requirementList(requirements)}${
                reason && !done ? `<br><span class="req-miss">${reason}</span>` : ''
              }`,
              btn(
                done ? t.done : `${icon(FlaskConical)} Pesquisar · ${cash(project.cost)}`,
                'research',
                id,
                done || Boolean(reason),
              ),
              `Nível ${project.level} · ${cash(project.cost)}`,
            );
          }).join('')
        );
      }
      case 'catalog':
        return (
          `<select id="biomeFilter" aria-label="Filtrar por bioma">
          <option value="-1">Todos os biomas · ${species.filter((f) => s.catalog[f.id]).length}/${species.length}</option>
          <option value="-2" ${this.biome === -2 ? 'selected' : ''}>Gigantes do mar · ${giants.filter((g) => s.catalog[g.id]).length}/6</option>
          ${BIOME_ORDER.map((id, i) => {
            const local = species.filter((f) => f.biome === i);
            return `<option value="${i}" ${i === this.biome ? 'selected' : ''}>${BIOMES[id].name} · ${local.filter((f) => s.catalog[f.id]).length}/${local.length}</option>`;
          }).join('')}</select>` +
          (this.biome === -2
            ? this.giantsGuide()
            : species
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
                .join(''))
        );
      case 'workshop':
        return (
          `<button class="guide-entry" data-action="giants"><span class="giant-art"></span><span><small>Guia de campo · ${giants.filter((g) => s.catalog[g.id]).length}/6</small>Gigantes do mar</span>${icon(ArrowRight)}</button>` +
          `<div class="hub-tag">${t.equipment}</div>` +
          entries(EQUIPMENT)
            .sort(
              ([a], [b]) => Number(b === 'rod' || b === 'net') - Number(a === 'rod' || a === 'net'),
            )
            .map(([id, e]) => {
              const tier = s.equipment[id],
                cost = e.costs[tier - 1],
                reason = tier < e.tiers.length ? upgradeReason(s, id) : undefined;
              return row(
                e.name + ' · ' + tierName(tier),
                e.description +
                  ' ' +
                  e.tiers[tier - 1] +
                  (tier < e.tiers.length ? ' → ' + e.tiers[tier] : '') +
                  (reason ? `<br><span class="req-miss">${reason}</span>` : ''),
                btn(cost ? t.improve + ' ' + cash(cost) : t.max, 'equipment', id, !cost),
              );
            })
            .join('') +
          `<div class="hub-tag">${t.facility}</div>` +
          entries(FACILITIES)
            .map(([id, f]) => {
              const level = s.facilities[id] ?? 0;
              const max = facilityMaxLevel(id);
              const cost = facilityCost(s, id);
              const reason = cost !== null ? facilityReason(s, id) : undefined;
              const title = f.name + (max > 1 ? ` · nível ${level}/${max}` : '');
              const label =
                cost === null
                  ? t.max
                  : level
                    ? `${t.upgrade} · ${cash(cost)}`
                    : `${t.install} · ${cash(cost)}`;
              return row(
                title,
                f.effect + (reason ? `<br><span class="req-miss">${reason}</span>` : ''),
                btn(label, 'facility', id, cost === null),
                level && max === 1 ? t.installed : '',
              );
            })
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
    const selectedMeal = s.meal && (s.dishes[s.meal] ?? 0) > 0 ? s.meal : null;
    this.root.innerHTML = `<div class="hub">
    <header class="hub-top"><div class="hub-brand"><img src="${logo}" alt="${pt.title}"></div>
     <div class="hub-stats">
      <div>${icon(s.forecast === 'clear' ? Sun : CloudRain)} ${WEATHER[s.forecast]}</div>
      <div>${icon(Compass)} ${t.level} ${stats.level} · ${Math.round(s.xp)} XP</div>
      <div>${icon(Shell)} ${s.coins} ${t.coins}</div>
      <button data-action="pause" title="${t.pause}" aria-label="${t.pause}">${icon(Pause)}</button>
     </div></header>
    <section class="hub-panel" data-section="${this.tab}">
     <div class="hub-tag">${t.harbor} &nbsp; / &nbsp; ${t.trip} ${String(s.trip + 1).padStart(2, '0')}</div>
     <h1>${t.title}</h1>
     <div class="hub-license">${progress}</div>
     <nav aria-label="Estação" role="tablist">${entries(t.tabs)
       .map(
         ([id, label]) =>
           `<button role="tab" aria-selected="${this.tab === id}" aria-pressed="${this.tab === id}" data-tab="${id}" class="${id === this.tab ? 'active' : ''}">${label}</button>`,
       )
       .join('')}</nav>
     <div class="hub-content">${this.list()}</div>
     <div class="hub-tip">${escape(this.message || t.tips[this.tab])}</div>
     <div class="hub-departure">
      <span class="hub-dish" title="${selectedMeal ? RECIPES[selectedMeal].effect : t.noDish}">${icon(
        selectedMeal ? ChefHat : Utensils,
      )} ${selectedMeal ? escape(RECIPES[selectedMeal].name) : t.noDish}</span>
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
    const content = this.root.querySelector<HTMLElement>('.hub-content')!;
    content.scrollTop = scroll;
    if (this.tab === 'orders') {
      const current = [
        ...content.querySelectorAll<HTMLButtonElement>('[data-action="order"]'),
      ].find((button) => button.textContent?.trim() !== t.completed);
      const article = current?.closest('article');
      if (article) {
        content.scrollTop = Math.max(
          0,
          content.scrollTop +
            article.getBoundingClientRect().top -
            content.getBoundingClientRect().top -
            4,
        );
      }
    }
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
            case 'giants':
              this.tab = 'catalog';
              this.biome = -2;
              this.message = '';
              this.render(true);
              break;
            case 'seeNet':
              this.tab = 'workshop';
              this.message = '';
              this.render(true);
              break;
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
            case 'feedAquarium':
              this.action(() => this.game.feedAquarium());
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
            case 'cook':
              this.action(() => this.game.cook(id as RecipeId));
              break;
            case 'meal':
              this.action(() =>
                this.game.selectMeal(this.game.state.meal === id ? null : (id as RecipeId)),
              );
              break;
            case 'research':
              this.action(() => this.game.researchProject(id as ResearchId));
              break;
          }
        }),
    );
  }
}
