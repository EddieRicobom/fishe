import { ArrowDown, ArrowUp, Crosshair, Ship, ChevronsRight, Fish } from 'lucide';
import { icon } from './menu';
import { pt } from '../data/pt';

export const touchMode = () => document.body.classList.contains('touch');
export function touchPad() {
  return `<div class="touch-controls">
 <div data-touch="move" id="stick" role="group" aria-label="Nadar"><i></i></div>
 <button type="button" data-touch="surface" aria-label="${pt.surface}">${icon(Ship)}${pt.surface}</button>
 <button type="button" data-touch="up" aria-label="${pt.up}">${icon(ArrowUp)}</button>
 <button type="button" data-touch="down" aria-label="${pt.down}">${icon(ArrowDown)}</button>
 <button type="button" data-touch="fire" aria-label="Capturar">${icon(Crosshair)}<span id="cool"></span></button>
 <button type="button" data-touch="dodge" aria-label="${pt.dodge}">${icon(ChevronsRight)}<span id="evade">${pt.dodge}</span></button>
 <button type="button" data-touch="lure" aria-label="${pt.lure}">${icon(Fish)}<span id="decoy">${pt.lure}</span></button>
 <button type="button" data-touch="switch" id="tool" aria-label="Trocar equipamento"></button></div>`;
}

type Contact = { kind: string; x: number; y: number; radius: number };
export class SwimInput {
  private active = new Map<number, Contact>();
  forward = 0;
  strafe = 0;
  sprint = false;
  get vertical() {
    let y = 0;
    for (const { kind } of this.active.values())
      y += Number(kind === 'up') - Number(kind === 'down');
    return y;
  }
  begin(e: PointerEvent, kind: string, element: HTMLElement) {
    if ([...this.active.values()].some((c) => c.kind === kind)) return;
    const rect = element.getBoundingClientRect();
    const stick = kind === 'move';
    this.active.set(e.pointerId, {
      kind,
      x: stick ? rect.left + rect.width / 2 : e.clientX,
      y: stick ? rect.top + rect.height / 2 : e.clientY,
      radius: rect.width * 0.35,
    });
    element.setPointerCapture(e.pointerId);
    this.move(e, () => {});
  }
  move(e: PointerEvent, turn: (dx: number, dy: number) => void) {
    const c = this.active.get(e.pointerId);
    if (!c) return;
    const x = e.clientX - c.x,
      y = e.clientY - c.y;
    if (c.kind === 'look') {
      turn(x, y);
      c.x = e.clientX;
      c.y = e.clientY;
    } else if (c.kind === 'move') {
      const length = Math.hypot(x, y),
        scale = length < c.radius * 0.16 ? 0 : 1 / Math.max(c.radius, length);
      this.forward = -y * scale;
      this.strafe = x * scale;
      this.sprint = length > c.radius * 1.16;
      const knob = document.querySelector<HTMLElement>('#stick i');
      if (knob)
        knob.style.transform = `translate(${this.strafe * c.radius}px,${-this.forward * c.radius}px)`;
      document.getElementById('stick')?.classList.toggle('boost', this.sprint);
    }
  }
  end(id: number) {
    if (this.active.get(id)?.kind === 'move') {
      this.forward = this.strafe = 0;
      this.sprint = false;
      document.querySelector<HTMLElement>('#stick i')?.style.removeProperty('transform');
      document.getElementById('stick')?.classList.remove('boost');
    }
    this.active.delete(id);
  }
  reset() {
    for (const id of this.active.keys()) this.end(id);
  }
}
