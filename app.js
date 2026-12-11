import { dayTwoAvailability, findNightlords } from './engine.mjs';
import { nightlordDisplay, reasonDisplay, weaknessLabels, weaknessMarkup } from './presentation.mjs';

const element = id => document.getElementById(id);
const state = { day1: '', day2: '', raid: '', event: '' };
const cards = new Map();
const buttons = {};
let data;
let openCardId = '';
let reverseMode = false;
let selectedLord = '';
let modeAnimation;
const details = element('unverified-dialog');
const modeSwitch = element('mode-switch');
const modePopup = element('mode-popup');

function showUnverified(id) {
  const entry = cards.get(id);
  if (!entry.reasons.length) return;
  openCardId = id;
  element('unverified-title').textContent = entry.name + ' · 未検証';
  const messages = entry.reasons.map(reasonId => {
    const reason = data.unverifiedReasons[reasonId];
    const item = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = reason.category;
    const text = document.createElement('p');
    text.textContent = reasonDisplay[reasonId] ?? reason.text;
    item.append(title, text);
    return item;
  });
  element('unverified-reasons').replaceChildren(...messages);
  dismissModePopup();
  details.showModal();
}

details.addEventListener('close', () => { openCardId = ''; });

function makeDay(group) {
  buttons[group] = new Map();
  for (const [id, [label, fullName = label]] of Object.entries(data[group])) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (label !== fullName) {
      button.title = fullName;
      button.setAttribute('aria-label', fullName);
    }
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      state[group] = state[group] === id ? '' : id;
      render();
    });
    buttons[group].set(id, button);
    element(group).append(button);
  }
}

function makeSelect(group, options) {
  const select = element(group);
  for (const [value, label] of Object.entries(options)) select.add(new Option(label, value));
  select.disabled = false;
  select.addEventListener('change', () => {
    state[group] = select.value;
    render();
  });
}

function makeCard(lord) {
  const card = document.createElement('li');
  const { label = lord.name, weaknesses } = nightlordDisplay[lord.id];
  const name = document.createElement('span');
  name.className = 'boss-name';
  name.textContent = label;
  name.style.setProperty('--name-fit', `${100 / (Array.from(label).length + 0.3)}cqi`);

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'boss-card';
  trigger.innerHTML = weaknessMarkup(weaknesses);
  trigger.append(name);
  trigger.addEventListener('click', () => {
    if (reverseMode) {
      selectedLord = lord.id;
      renderReverse();
    } else {
      showUnverified(lord.id);
    }
  });
  card.append(trigger);
  cards.set(lord.id, { card, trigger, name: label, weaknesses: weaknessLabels(weaknesses), reasons: [] });
  element('cards').append(card);
}

function render() {
  for (const group of ['raid', 'event']) element(group).value = state[group];
  const availability = dayTwoAvailability(data, state.day1);
  const wasCleared = state.day2 && availability[state.day2] === 'unavailable';
  if (wasCleared) state.day2 = '';

  element('day2').toggleAttribute('data-filtered', Boolean(state.day1));
  for (const [id, button] of buttons.day2) {
    const result = availability[id];
    const fullName = data.day2[id][1] ?? data.day2[id][0];
    const note = { available: '', unverified: '未検証', unavailable: '出現不可' }[result];
    button.disabled = result === 'unavailable';
    button.dataset.availability = result;
    button.setAttribute('aria-label', note ? fullName + '、' + note : fullName);
    button.title = note ? fullName + ' · ' + note : fullName;
  }
  for (const group of ['day1', 'day2']) {
    for (const [id, button] of buttons[group]) {
      button.setAttribute('aria-pressed', String(state[group] === id));
    }
  }

  const { status, candidates, unverifiedDetails, reason } = findNightlords(data, state);
  for (const [id, entry] of cards) {
    const { card, trigger, name, weaknesses } = entry;
    const active = candidates.includes(id);
    entry.reasons = unverifiedDetails[id] ?? [];
    const unresolved = entry.reasons.length > 0;
    card.dataset.state = status === 'initial' ? 'initial' : !active ? 'excluded' : unresolved ? 'unverified' : 'candidate';
    card.classList.toggle('excluded', !active);
    card.classList.toggle('single', active && status === 'single');
    card.classList.toggle('unverified', unresolved);
    trigger.removeAttribute('aria-pressed');
    const marker = unresolved ? '未検証' : active ? '候補' : '候補外';
    trigger.disabled = !unresolved;
    if (unresolved) trigger.setAttribute('aria-haspopup', 'dialog');
    else trigger.removeAttribute('aria-haspopup');
    trigger.setAttribute('aria-label', `${name}、${marker}${unresolved ? 'の理由を表示' : ''}。弱点 ${weaknesses.join('、')}`);
    card.title = `${name} · ${marker}`;
    if (!unresolved && details.open && openCardId === id) details.close();
  }

  element('current-count').textContent = candidates.length;
  element('total-count').textContent = '/ ' + cards.size;
  const messages = {
    initial: '観測したボスやイベントを選択',
    ready: '該当する候補',
    single: '候補は1体',
    incomplete: candidates.length === 1 ? '未検証の候補が1体 · タップで理由' : '金枠は未検証 · タップで理由',
    conflict: '条件が一致しません',
  };
  let message = messages[status];
  if (reason === 'exclusiveEvents') message = '条件不一致 · 襲撃と突発イベントは択一';
  else if (reason === 'nonFilteringRaid' && status === 'ready') message = 'この襲撃は全標的で発生する可能性があります';
  else if (status === 'ready' && state.event === 'unknown' && candidates.length === cards.size) message = '種類不明のため候補は変わりません';
  if (wasCleared) message = '2日目の選択を解除 · ' + message;
  const accessibleCount = document.createElement('span');
  accessibleCount.className = 'sr-only';
  accessibleCount.textContent = `${candidates.length}体。`;
  element('status').replaceChildren(accessibleCount, message);
}

function makeReverseCandidates(group, options) {
  const items = [];
  if (!selectedLord) return items;
  for (const [id, names] of Object.entries(options)) {
    const { candidates, unverifiedDetails } = findNightlords(data, { [group]: id });
    if (!candidates.includes(selectedLord)) continue;
    const [label, fullName = label] = Array.isArray(names) ? names : [names];
    const item = document.createElement('li');
    item.textContent = label;
    if (fullName !== label) {
      item.title = fullName;
      item.setAttribute('aria-label', fullName);
    }
    if (unverifiedDetails[selectedLord]?.length) {
      item.classList.add('unverified-choice');
      const marker = document.createElement('span');
      marker.className = 'sr-only';
      marker.textContent = '、未検証';
      item.append(marker);
      item.title = fullName + ' · 未検証';
      item.setAttribute('aria-label', fullName + '、未検証');
    }
    items.push(item);
  }
  return items;
}

function renderReverse() {
  for (const group of ['day1', 'day2']) {
    element('reverse-' + group).replaceChildren(...makeReverseCandidates(group, data[group]));
  }
  for (const [group, options] of [['raid', data.raids], ['event', data.events]]) {
    const result = element('reverse-' + group);
    const items = makeReverseCandidates(group, options);
    result.replaceChildren();
    if (items.length) {
      const list = document.createElement('ul');
      list.className = 'event-candidates';
      list.setAttribute('role', 'list');
      list.append(...items);
      result.append(list);
    } else if (selectedLord) {
      const empty = document.createElement('p');
      empty.className = 'reverse-note';
      empty.textContent = '該当なし';
      result.append(empty);
    }
  }
  for (const [id, { card, trigger, name, weaknesses }] of cards) {
    card.removeAttribute('data-state');
    card.classList.remove('excluded', 'single', 'unverified');
    card.removeAttribute('title');
    trigger.disabled = false;
    trigger.removeAttribute('aria-haspopup');
    trigger.setAttribute('aria-pressed', String(id === selectedLord));
    trigger.setAttribute('aria-label', `${name}。弱点 ${weaknesses.join('、')}`);
  }
  element('nameless-note').hidden = selectedLord !== 'nameless';
  element('status').textContent = selectedLord
    ? cards.get(selectedLord).name + 'の出現候補'
    : '夜の王を選択してください';
}

function dismissModePopup() {
  modeAnimation?.cancel();
  modeAnimation = undefined;
  modePopup.hidden = true;
}

function showModePopup() {
  dismissModePopup();
  element('mode-normal').hidden = reverseMode;
  element('mode-reverse').hidden = !reverseMode;
  modePopup.hidden = false;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  modeAnimation = modePopup.animate(reducedMotion ? [{ opacity: 1 }, { opacity: 1 }] : [
    { opacity: 0 },
    { opacity: 1, offset: 180 / 2380 },
    { opacity: 1, offset: 2200 / 2380 },
    { opacity: 0 },
  ], { duration: 2380, fill: 'both' });
  const animation = modeAnimation;
  animation.onfinish = () => {
    if (modeAnimation === animation) dismissModePopup();
  };
}

async function start() {
  const response = await fetch(new URL('./boss-data.json', import.meta.url));
  if (!response.ok) throw new Error('Boss data unavailable');
  data = await response.json();
  makeDay('day1');
  makeDay('day2');
  makeSelect('raid', data.raids);
  makeSelect('event', { unknown: '発生済み・種類不明', ...data.events });
  data.nightlords.forEach(makeCard);
  for (const group of ['day1', 'day2']) {
    element('reverse-' + group).style.setProperty('--day-rows', Math.ceil(buttons[group].size / 3));
  }
  modeSwitch.disabled = false;
  modeSwitch.addEventListener('click', () => {
    if (details.open) details.close();
    reverseMode = !reverseMode;
    document.body.toggleAttribute('data-reverse', reverseMode);
    modeSwitch.setAttribute('aria-checked', String(reverseMode));
    if (reverseMode) renderReverse();
    else {
      element('nameless-note').hidden = true;
      render();
    }
    showModePopup();
  });
  const reset = element('reset');
  reset.disabled = false;
  reset.addEventListener('click', () => {
    if (reverseMode) {
      selectedLord = '';
      renderReverse();
    } else {
      for (const group of Object.keys(state)) state[group] = '';
      render();
    }
  });
  render();
}

start().catch(() => {
  element('load-error').hidden = false;
  element('status').textContent = '判定データ不足 · データの読み込みに失敗';
});
