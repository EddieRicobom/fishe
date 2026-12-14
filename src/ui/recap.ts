import { ArrowRight, Fish, LifeBuoy, Trophy, X } from 'lucide';
import type { CatchRecord } from '../core/types';
import { catchName } from '../data/big-catches';
import { pt } from '../data/pt';
import { icon } from './menu';
import './recap.css';

const number = new Intl.NumberFormat('pt-BR');
const count = (quantity: number, singular: string, plural: string) =>
  `${number.format(quantity)} ${quantity === 1 ? singular : plural}`;

interface ExpeditionRecap {
  rescue?: string;
  xp: number;
  resumed: boolean;
  ready: number;
  catchBatch: { record: CatchRecord; value: number }[];
}

export function showExpeditionRecap(root: HTMLElement, recap: ExpeditionRecap) {
  const content = root.querySelector<HTMLElement>('.hub-content');
  if (!content) return;

  const { catchBatch, rescue, xp, resumed, ready } = recap;
  const best = catchBatch.reduce<(typeof catchBatch)[number] | undefined>(
    (current, entry) => (!current || entry.value > current.value ? entry : current),
    undefined,
  );
  const value = catchBatch.reduce((sum, entry) => sum + entry.value, 0);
  const card = document.createElement('section');
  card.className = 'expedition-recap';
  card.toggleAttribute('data-rescue', !!rescue);
  card.setAttribute('aria-label', 'Resumo da expedição');
  card.innerHTML = `
    <div class="expedition-recap-heading">
      <span class="expedition-recap-icon" aria-hidden="true">${icon(rescue ? LifeBuoy : Fish)}</span>
      <div><h2>${rescue ? 'Resgate concluído' : 'De volta à estação'}</h2>
      <p class="expedition-recap-detail"></p></div>
      <button class="expedition-recap-close" type="button" aria-label="Fechar resumo">${icon(X)}</button>
    </div>
    <div class="expedition-recap-stats">
      <span><strong>+${number.format(xp)} XP</strong>${resumed ? 'nesta sessão' : 'na expedição'}</span>
      <span><strong>${count(value, 'concha', 'conchas')}</strong>valor do lote</span>
      <span><strong>${count(ready, 'pedido', 'pedidos')}</strong>${ready === 1 ? 'pronto para entrega' : 'prontos para entrega'}</span>
    </div>
    ${
      best
        ? `<div class="expedition-recap-best">
      <span aria-hidden="true">${icon(Trophy)}</span><div><small>Captura mais valiosa</small><strong></strong></div>
      <b>${count(best.value, 'concha', 'conchas')}</b>
    </div>`
        : ''
    }
    <button class="expedition-recap-stock" type="button">Abrir estoque <span aria-hidden="true">${icon(ArrowRight)}</span></button>`;

  card.querySelector('.expedition-recap-detail')!.textContent = [
    rescue,
    `${count(catchBatch.length, 'captura trazida', 'capturas trazidas')}.`,
  ]
    .filter(Boolean)
    .join(' ');
  if (best) {
    card.querySelector('.expedition-recap-best strong')!.textContent = catchName(
      best.record.speciesId,
    );
  }
  card.querySelector<HTMLButtonElement>('.expedition-recap-close')!.onclick = () => {
    card.remove();
    root.querySelector<HTMLButtonElement>('.hub nav .active')?.focus({ preventScroll: true });
  };
  card.querySelector<HTMLButtonElement>('.expedition-recap-stock')!.onclick = () => {
    const selector = 'button[data-tab="inventory"]';
    root.querySelector<HTMLButtonElement>(selector)?.click();
    root.querySelector<HTMLButtonElement>(selector)?.focus({ preventScroll: true });
  };
  content.prepend(card);
  content.scrollTop = 0;
}

export class CatchFeedback {
  private readonly region = document.createElement('div');
  private timer = 0;

  constructor(anchor: HTMLElement) {
    this.region.className = 'catch-feedback';
    this.region.setAttribute('aria-live', 'polite');
    this.region.setAttribute('aria-atomic', 'true');
    anchor.before(this.region);
  }

  clear() {
    window.clearTimeout(this.timer);
    this.region.replaceChildren();
  }

  show(records: CatchRecord[], scene: 'boat' | 'dive') {
    const best = records.reduce((current, entry) =>
      entry.value > current.value ? entry : current,
    );
    const card = document.createElement('div');
    card.dataset.rare = String(best.rarity >= 2);
    const label = scene === 'dive' ? 'Captura registrada' : 'Captura a bordo';
    card.innerHTML = `<span class="catch-feedback-icon" aria-hidden="true">${icon(Fish)}</span>
      <div><span>${records.length === 1 ? label : count(records.length, 'captura', 'capturas')}</span>
      <strong></strong><small></small></div>`;
    card.querySelector('strong')!.textContent = catchName(best.speciesId);
    card.querySelector('small')!.textContent =
      `${pt.levels[best.rarity]} · ${number.format(best.length)} cm`;
    this.clear();
    this.region.append(card);
    this.timer = window.setTimeout(() => this.clear(), 3300);
  }

  destroy() {
    this.clear();
    this.region.remove();
  }
}
