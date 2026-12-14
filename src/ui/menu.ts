import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  ChevronRight,
  CirclePlus,
  Compass,
  createElement,
  Fish,
  Gamepad2,
  LogOut,
  Maximize,
  Play,
  Save,
  Settings2,
  Ship,
  Volume2,
  VolumeX,
  X,
  type IconNode,
} from 'lucide';
import logo from './fishe.png';
import { CONTROL_ACTIONS, keyName } from '../core/controls';
import type { ControlAction, Settings } from '../core/types';
import { pt as t } from '../data/pt';
export const icon = (node: IconNode) => createElement(node).outerHTML;
export type Page = 'pause' | 'settings' | 'controls' | 'remap' | 'credits' | 'confirm';
const button = (id: string, label: string, node: IconNode, prime = false) =>
  `<button class="choice ${prime ? 'gold' : ''}" data-act="${id}">${icon(node)}<span>${label}</span>${icon(prime ? ArrowRight : ChevronRight)}</button>`;
export const small = (action: string, name: string, node: IconNode) =>
  `<button data-act="${action}" class="small" title="${name}" aria-label="${name}">${icon(node)}</button>`;
export function title(saved: boolean, volume: number) {
  return `<section class="title">
 <div class="corner">${small('sound', t.sound, volume ? Volume2 : VolumeX)}${document.fullscreenEnabled ? small('full', t.fullscreen, Maximize) : ''}</div>
 <div class="opening ${saved ? 'saved' : ''}">
 <h1><img src="${logo}" alt="${t.title}"></h1>
 <div class="choices">
 ${saved ? button('resume', t.resume, Play, true) : ''}
 ${button('new', t.start, saved ? CirclePlus : Ship, !saved)}
 ${button('controls', t.controls, Gamepad2)}
 ${button('settings', t.settings, Settings2)}
 </div></div>
 <footer><button data-act="credits">${icon(Anchor)}${t.credits}</button><span>${t.version}</span></footer>
 </section>`;
}
export function dialog(page: Page, s: Settings, capturing: ControlAction | null = null) {
  let content = '';
  const heads = {
    pause: t.paused,
    credits: t.credits,
    settings: t.settingsTitle,
    controls: t.controls,
    remap: t.remapTitle,
    confirm: t.start,
  };
  if (page === 'pause')
    content =
      button('resume', t.resume, Play, true) +
      button('save', t.save, Save) +
      button('controls', t.controls, BookOpen) +
      button('settings', t.settings, Settings2) +
      button('exit', t.exit, LogOut);
  if (page === 'controls') {
    const lines = document.body.classList.contains('touch') ? t.touchHelp : t.help(s.bindings);
    content =
      `<div class="manual">${lines.map(([a, b]) => `<p><strong>${a}</strong>${b}</p>`).join('')}</div>` +
      button('remap', t.remap, Gamepad2);
  }
  if (page === 'remap') {
    content =
      `<p class="remap-status" role="status" aria-live="polite">${
        capturing ? t.pressKey(t.keyActions[capturing]) : t.remapHint
      }</p>` +
      `<div class="keymap">${CONTROL_ACTIONS.map((action) => {
        const label = t.keyActions[action];
        return `<div class="keyrow"><span>${label}</span><button class="keybind ${
          capturing === action ? 'capturing' : ''
        }" data-bind="${action}" aria-label="${label}: ${keyName(s.bindings[action])}"><kbd>${
          capturing === action ? '…' : keyName(s.bindings[action])
        }</kbd></button></div>`;
      }).join('')}</div>` +
      button('resetBindings', t.resetBindings, Settings2);
  }
  if (page === 'credits') content = `<p>${t.thanks}</p><p>${t.made}</p>`;
  if (page === 'confirm')
    content =
      `<p>${t.erase}</p>` +
      button('start', t.confirm, Check, true) +
      button('back', t.cancel, ArrowLeft);
  if (page === 'settings')
    content = `<label>${t.quality}<select id="quality">${Object.entries(t.options)
      .map(
        ([id, label]) =>
          `<option value="${id}" ${s.quality === id ? 'selected' : ''}>${label}</option>`,
      )
      .join('')}</select></label>
 <label>${t.volume}<input id="masterVolume" type="range" min="0" max="1" step=".01" value="${s.masterVolume}"></label>
 <label>${t.sens}<input id="mouseSensitivity" type="range" min=".05" max="1" step=".01" value="${s.mouseSensitivity}"></label>
 <label>${t.motion}<input id="reducedMotion" type="checkbox" ${s.reducedMotion ? 'checked' : ''}></label>
 <label>${t.highContrast}<input id="highContrast" type="checkbox" ${s.highContrast ? 'checked' : ''}></label>
 <label>${t.largeText}<input id="largeText" type="checkbox" ${s.largeText ? 'checked' : ''}></label>
 <label>${t.subtitles}<input id="subtitles" type="checkbox" ${s.subtitles ? 'checked' : ''}></label>`;
  const emblem =
    page === 'settings'
      ? AudioLines
      : page === 'credits'
        ? Fish
        : page === 'controls' || page === 'remap'
          ? Gamepad2
          : Compass;
  return `<section role="dialog" aria-modal="true" aria-label="${heads[page]}" class="dialog ${page}">
 ${small('back', t.back, X)}<div class="emblem">${icon(emblem)}</div><h2>${heads[page]}</h2>${content}${page === 'pause' || page === 'confirm' ? '' : button('back', t.back, ArrowLeft)}</section>`;
}
