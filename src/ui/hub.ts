import type { Game } from '../core/game';
import type { BaitId, EquipmentId, FacilityId } from '../core/types';
import { species } from '../data/species';
import { EQUIPMENT, FACILITIES, BAITS, ORDERS } from '../data/progression';
import { HUB_TEXT as t } from '../data/hubText';
import { createElement, Sun, CloudRain } from 'lucide';
import './hub.css';

type Tab = keyof typeof t.tabs;
export class Hub {
  private tab: Tab = 'orders';
  private message = '';
  private departure: 'day' | 'night' = 'day';
  constructor(private root: HTMLElement, private game: Game, private onChange: () => void, private onPause: () => void) {}
  get tank(): string[] | null { return this.tab === 'aquarium' ? this.game.state.aquarium.map(f => f.speciesId) : null; }
  private action(fn: () => {ok:boolean;message:string}) { const result = fn(); this.message = result.message; this.onChange(); if (this.game.state.scene === 'hub') this.render(); }
  render(): void {
    const scroll = this.root.querySelector('.hub-content')?.scrollTop ?? 0;
    const s = this.game.state;
    const name = (id:string) => species.find(f => f.id === id)?.name ?? id;
    const escape = (value: unknown) => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] ?? c));
    const card = (title:string, detail:string, button = '') => `<article class="hub-card"><div class="hub-row"><strong>${escape(title)}</strong>${button}</div><div class="hub-muted">${escape(detail)}</div></article>`;
    const btn = (label:string, action:string, id = '') => `<button data-action="${action}" data-id="${escape(id)}">${escape(label)}</button>`;
    let content = '';
    if (this.tab === 'inventory') content = `${btn('Vender tudo','sellAll')}${s.inventory.map(f => card(name(f.speciesId), `${f.weight.toFixed(1)} kg · ${f.length.toFixed(0)} cm · ${f.value} moedas`, btn('Vender','sell',f.id) + btn('Expor','exhibit',f.id))).join('')}`;
    if (this.tab === 'aquarium') content = s.aquarium.map(f => card(name(f.speciesId), `${f.length.toFixed(0)} cm · ${f.weight.toFixed(1)} kg`, btn('Retirar','remove',f.id))).join('');
    if (this.tab === 'catalog') content = `<div class="hub-card">${[0, 1].map(b => `${b === 0 ? 'Recife' : 'Zona Crepuscular'}: ${species.filter(f => f.biome === b && s.catalog[f.id]).length}/${species.filter(f => f.biome === b).length} espécies`).join(' · ')}</div>` + species.map(f => { const entry = s.catalog[f.id]; return card(entry ? f.name : '???', entry ? `${f.description} · ${entry.count} capturas · recordes: ${entry.maxLength.toFixed(0)} cm, ${entry.maxWeight.toFixed(1)} kg · última: ${entry.lastCatch.biome === 'reef' ? 'Recife' : 'Zona Crepuscular'}, ${entry.lastCatch.depth.toFixed(0)} m, ${entry.lastCatch.hour.toFixed(0)}h, ${entry.lastCatch.weather === 'clear' ? 'céu limpo' : 'chuva'}, ${BAITS[entry.lastCatch.bait].name}` : f.hint); }).join('');
    if (this.tab === 'orders') content = ORDERS.map(o => card(o.title + ' · ' + o.npc, o.description + ' · recompensa: ' + o.reward + ' moedas · prazo: expedição ' + s.orders[o.id].deadline + (s.orders[o.id].completed ? ' · concluída' : ''), btn('Entregar','order',o.id))).join('');
    if (this.tab === 'workshop') content = `<span class="hub-tag">Equipamentos</span>${Object.entries(EQUIPMENT).map(([id,e]) => card(e.name + ' · nível ' + s.equipment[id as EquipmentId], e.description + ' · custo: ' + (e.costs[s.equipment[id as EquipmentId] - 1] ?? 'máximo'), btn('Melhorar','equipment',id))).join('')}<span class="hub-tag">Estação</span>${Object.entries(FACILITIES).map(([id,f]) => card(f.name, f.effect + ' · ' + (s.facilities[id as FacilityId] ? 'instalada' : f.cost + ' moedas'), btn('Melhorar','facility',id))).join('')}<span class="hub-tag">Isca selecionada</span><div class="hub-actions">${Object.entries(BAITS).map(([id,b]) => btn(b.name + (s.bait === id ? ' ✓' : ''),'bait',id)).join('')}</div>`;
    this.root.innerHTML = `<div class="hub"><header class="hub-top"><div class="hub-brand">Maré Rara</div><div class="hub-stats"><div class="hub-pill"><span class="hub-weather-icon"></span> ${s.forecast === 'clear' ? t.clear : t.rain}</div><div class="hub-pill">${t.level} ${Math.floor(s.xp / 50) + 1} · ${s.xp} XP</div><div class="hub-pill">${s.coins} ${t.coins}</div><div class="hub-pill">${t.trip} ${s.trip + 1}</div><button data-action="pause">${t.pause}</button></div></header><section class="hub-panel ${['catalog','inventory','workshop'].includes(this.tab) ? 'hub-panel-wide' : ''}"><div class="hub-tag">${t.harbor}</div><h1>${t.title}</h1><p class="hub-sub">${t.subtitle} · ${t.bait}: ${BAITS[s.bait].name}</p><p class="hub-sub">${t.deep} · ${Math.floor(s.xp / 50) + 1 >= 2 ? "✓" : "○"} reputação · ${s.facilities.workshop ? "✓" : "○"} oficina · ${s.facilities.research ? "✓" : "○"} pesquisa · ${s.equipment.tank >= 2 ? "✓" : "○"} cilindro</p><nav class="hub-tabs">${Object.entries(t.tabs).map(([key,label]) => `<button data-tab="${key}" class="${key === this.tab ? 'active' : ''}">${label}</button>`).join('')}</nav><div class="hub-content">${content || `<p class="hub-empty">${t.empty}</p>`}</div><p class="hub-sub">${escape(this.message || t.tip)}</p><div class="hub-departure"><span>${t.departure}</span><button data-action="day" class="${this.departure === 'day' ? 'active' : ''}">${t.day}</button><button data-action="night" class="${this.departure === 'night' ? 'active' : ''}">${t.night}</button></div><footer class="hub-footer"><button class="primary" data-action="start">${t.start} →</button></footer></section></div>`;
    const contentElement = this.root.querySelector<HTMLElement>('.hub-content');
    if (contentElement) contentElement.scrollTop = scroll;
    this.root.querySelector('.hub-weather-icon')?.appendChild(createElement(s.forecast === 'clear' ? Sun : CloudRain));
    this.root.querySelectorAll<HTMLButtonElement>('button').forEach(el => el.onclick = () => {
      if (el.dataset.tab) { this.tab = el.dataset.tab as Tab; this.onChange(); this.render(); return; }
      const id = el.dataset.id ?? '';
      switch (el.dataset.action) {
        case 'pause': this.onPause(); break;
        case 'day': this.departure = 'day'; this.render(); break;
        case 'night': this.departure = 'night'; this.render(); break;
        case 'start': this.action(() => this.game.startExpedition(this.departure)); break;
        case 'sellAll': this.action(() => this.game.sellAll()); break;
        case 'sell': this.action(() => this.game.sell(id)); break;
        case 'exhibit': this.action(() => this.game.exhibit(id)); break;
        case 'remove': this.action(() => this.game.removeExhibit(id)); break;
        case 'order': this.action(() => this.game.fulfillOrder(id)); break;
        case 'equipment': this.action(() => this.game.buyEquipment(id as EquipmentId)); break;
        case 'facility': this.action(() => this.game.buyFacility(id as FacilityId)); break;
        case 'bait': this.action(() => this.game.selectBait(id as BaitId)); break;
      }
    });
  }
}
