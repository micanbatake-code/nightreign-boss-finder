import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { findNightlords } from '../engine.mjs';

const data = JSON.parse(readFileSync(new URL('../boss-data.json', import.meta.url)));

const browserProfile = mkdtempSync(join(tmpdir(), 'boss-finder-ui-'));
const browser = spawn('chromium', ['--headless', '--no-sandbox', '--no-proxy-server',
  '--disable-background-networking', '--disable-gpu', '--remote-debugging-pipe',
  `--user-data-dir=${browserProfile}`], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const waiting = new Map();
let nextId = 0;
let buffer = '';
let sessionId;
browser.stdio[4].setEncoding('utf8');
browser.stdio[4].on('data', chunk => {
  buffer += chunk;
  const parts = buffer.split('\0');
  buffer = parts.pop();
  for (const part of parts) {
    const response = JSON.parse(part);
    if (!waiting.has(response.id)) continue;
    const { resolve, reject } = waiting.get(response.id);
    waiting.delete(response.id);
    if (response.error) reject(new Error(response.error.message));
    else resolve(response.result);
  }
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  waiting.set(id, { resolve, reject });
  browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
});
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (response.exceptionDetails) throw new Error(JSON.stringify(response.exceptionDetails));
  return response.result.value;
}
const metrics = (width, height) => send('Emulation.setDeviceMetricsOverride', {
  width, height, deviceScaleFactor: 1, mobile: width < 650
});
const timeout = setTimeout(() => browser.kill(), 25000);
try {
  const { targetId } = await send('Target.createTarget', { url:'about:blank' });
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten:true }));
  await metrics(390, 844);
  await send('Page.navigate', { url:process.argv[2] });
  for (let i = 0; i < 50 && !(await evaluate("document.querySelectorAll('#cards li').length === 10")); i++) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (process.env.BOSS_FINDER_TEST_OFFLINE === '1') {
    await send('Network.enable');
    await send('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0
    });
    assert.equal(await evaluate('navigator.onLine'), false);
  }
  assert.equal(await evaluate("document.querySelectorAll('#day1 button').length"), 18);
  assert.equal(await evaluate("document.querySelectorAll('#day2 button').length"), 17);
  assert.equal(await evaluate("document.querySelector('#raid').options.length"), 8);
  assert.equal(await evaluate("document.querySelector('#event').options.length"), 8);
  const original = await evaluate("Array.from(document.querySelectorAll('#cards li'), el => el.textContent)");
  assert.deepEqual(original.map(name => name.trim()), [
    'グラディウス', 'エデレ', 'グノスター', 'マリス', 'リブラ',
    'フルゴール', 'カリゴ', 'ナメレス', '安寧者たち', 'ストラゲス'
  ]);
  const observedStyles = state => evaluate(`(() => {
    const card = document.querySelector('[data-state="${state}"]');
    const style = getComputedStyle(card);
    return [style.borderTopWidth, style.borderTopColor, style.backgroundColor, style.color,
      getComputedStyle(card.firstElementChild).opacity];
  })()`);
  assert.deepEqual(await observedStyles('initial'), ['1px','rgb(204, 204, 204)','rgb(255, 255, 255)','rgb(32, 32, 32)','1']);
  const originalDay2 = await evaluate("Array.from(document.querySelectorAll('#day2 button'), el => el.textContent)");
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const change = (selector, value) => evaluate(`(el => {
    el.value = ${JSON.stringify(value)};
    el.dispatchEvent(new Event('change'));
  })(document.querySelector(${JSON.stringify(selector)}))`);
  const status = () => evaluate("document.querySelector('#status').textContent");
  const order = () => evaluate("Array.from(document.querySelectorAll('#day2 button'), el => el.textContent)");
  const day2 = index => `#day2 button:nth-child(${index})`;
  const day1 = index => `#day1 button:nth-child(${index})`;
  const buttonState = index => evaluate(`((el) => [el.dataset.availability, el.disabled,
    el.getAttribute('aria-pressed'), getComputedStyle(el).borderTopColor]
  )(document.querySelector(${JSON.stringify(day2(index))}))`);
  const day2Style = index => evaluate(`((style) => [style.borderTopWidth, style.borderTopColor,
    style.backgroundColor, style.color]
  )(getComputedStyle(document.querySelector(${JSON.stringify(day2(index))})))`);
  const unfilteredStyle = await day2Style(2);
  assert.deepEqual(unfilteredStyle, ['1px', 'rgba(0, 0, 0, 0)', 'rgb(240, 240, 240)', 'rgb(32, 32, 32)']);
  assert.deepEqual(await evaluate(`((link) => [link.href, link.target, link.rel])
    (document.querySelector('.source-credit a'))`),
    ['https://kamikouryaku.net/nightreign_eldenring/', '_blank', 'noopener']);

  await click(day2(14)); // DAY 02 can be chosen before DAY 01.
  assert.equal((await buttonState(14))[2], 'true');
  await click(day1(2));
  assert.match(await status(), /2日目の選択を解除/);
  assert.deepEqual((await buttonState(14)).slice(0, 3), ['unavailable', true, 'false']);
  await click(day2(14));
  assert.equal((await buttonState(14))[2], 'false');
  assert.deepEqual((await buttonState(2)).slice(0, 3), ['available', false, 'false']);
  assert.deepEqual(await day2Style(2), ['1px', 'rgb(32, 32, 32)', 'rgb(255, 255, 255)', 'rgb(32, 32, 32)']);
  assert.deepEqual(await day2Style(14), ['1px', 'rgb(238, 238, 238)', 'rgb(246, 246, 246)', 'rgb(146, 146, 146)']);
  assert.deepEqual(await buttonState(8), ['unverified', false, 'false', 'rgb(207, 180, 119)']);
  assert.deepEqual(await order(), originalDay2);

  await click(day2(8));
  assert.equal((await buttonState(8))[2], 'true');
  assert.match(await status(), /未検証の候補が1体/);
  assert.equal(await evaluate("document.querySelectorAll('.single').length"), 0);
  assert.deepEqual(await observedStyles('unverified'), ['1px','rgb(199, 177, 124)','rgb(255, 253, 248)','rgb(139, 121, 86)','1']);
  assert.deepEqual(await observedStyles('excluded'), ['1px','rgb(238, 238, 238)','rgb(246, 246, 246)','rgb(188, 188, 188)','1']);
  assert.deepEqual(await evaluate(`[
    getComputedStyle(document.querySelector('.excluded .attribute-symbol')).stroke,
    getComputedStyle(document.querySelector('.excluded .attribute-background')).fill
  ]`), ['rgb(197, 197, 197)', 'rgb(232, 232, 232)']);
  await click('.unverified .boss-card');
  assert.equal(await evaluate("document.querySelector('dialog').open"), true);
  assert.match(await evaluate("document.querySelector('#unverified-title').textContent"), /ナメレス/);
  assert.match(await evaluate("document.querySelector('#unverified-reasons').textContent"), /明示的な記載の矛盾/);
  assert.match(await evaluate("document.querySelector('#unverified-reasons').textContent"),
    /すべての出現パターンが確認されていないため、ナメレスである可能性があります。/);
  if (process.argv[3]) {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(process.argv[3], Buffer.from(data, 'base64'));
  }
  await click('#unverified-dialog button');
  assert.equal(await evaluate("document.querySelector('dialog').open"), false);

  await click(day1(2)); // Clearing DAY 01 unlocks all buttons and keeps a valid selection.
  assert.equal(await evaluate("document.querySelectorAll('#day2 :disabled').length"), 0);
  assert.deepEqual((await buttonState(8)).slice(0, 3), ['available', false, 'true']);
  assert.deepEqual(await order(), originalDay2);

  await click(day1(15)); // DLC branch removes the now impossible second-day selection.
  assert.deepEqual((await buttonState(8)).slice(0, 3), ['unavailable', true, 'false']);
  await click(day2(14));
  assert.equal((await buttonState(14))[2], 'true');
  assert.deepEqual((await day2Style(14)).slice(2), ['rgb(0, 0, 0)', 'rgb(255, 255, 255)']);
  assert.deepEqual(await observedStyles('candidate'), ['1px','rgb(32, 32, 32)','rgb(255, 255, 255)','rgb(32, 32, 32)','1']);
  assert.equal(await evaluate("document.querySelector('#current-count').textContent"), '1');
  await click(day1(16)); // A DAY 01 change in the same branch preserves a valid selection.
  assert.equal((await buttonState(14))[2], 'true');
  await click(day1(17)); // Different DLC branch.
  assert.deepEqual((await buttonState(14)).slice(0, 3), ['unavailable', true, 'false']);
  assert.deepEqual((await buttonState(16)).slice(0, 3), ['available', false, 'false']);

  await change('#raid', 'omen');
  await change('#event', 'threat');
  assert.match(await status(), /条件不一致/);
  await click('#reset');
  assert.deepEqual(await evaluate("[document.querySelectorAll('[aria-pressed=true]').length, document.querySelector('#raid').value, document.querySelector('#event').value]"), [0, '', '']);
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('#cards li'), el => el.textContent)"), original);
  assert.deepEqual(await order(), originalDay2);
  assert.deepEqual(await day2Style(2), unfilteredStyle);
  if (process.argv[4]) {
    await evaluate("document.querySelector('main').scrollTop = 0");
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(process.argv[4], Buffer.from(data, 'base64'));
  }
  const sizes = [[320,568],[375,667],[390,844],[402,874],[430,932],[844,390],[1280,800]];
  const checkHeader = async mode => {
    const header = await evaluate(`(() => {
      document.querySelector('main').scrollTop = 0;
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const brand = rect('.brand');
      const visible = [...document.querySelectorAll('.header-daphne img')].filter(img => img.getClientRects().length);
      const img = visible[0];
      if (visible.length !== 1) return { count: visible.length };
      const image = img.getBoundingClientRect();
      const toggle = rect('#mode-switch');
      const reset = rect('#reset');
      const center = box => box.top + box.height / 2;
      const expectedWidth = Math.min(50, Math.max(40, innerWidth / 8));
      return {
        gap: image.left - brand.right,
        aligned: [brand, toggle, reset].every(box => Math.abs(center(box) - center(image)) < 0.1),
        fits: image.right < toggle.left && toggle.right <= reset.left && reset.right <= innerWidth &&
          image.top >= rect('main').top && image.bottom <= rect('.masthead').bottom &&
          (document.body.hasAttribute('data-reverse') || image.bottom <= rect('.days').top) &&
          document.querySelector('main').scrollWidth <= innerWidth,
        imageLoaded: img.complete && img.naturalWidth === 512 && img.naturalHeight === 512 &&
          Math.abs(image.height - image.width) < 0.1 && Math.abs(image.width - expectedWidth) < 0.1,
        correctSource: img.src === document.querySelector('#mode-${mode} img').src,
        plain: !document.querySelector('.nameless-aura') && getComputedStyle(img).animationName === 'none' &&
          getComputedStyle(img).filter === 'none',
        bounds: [rect('.masthead'), brand, image, toggle, reset].map(r => [r.x, r.y, r.width, r.height])
      };
    })()`);
    const { bounds, ...checks } = header;
    assert.deepEqual(checks, { gap: 11, aligned: true, fits: true, imageLoaded: true,
      correctSource: true, plain: true }, mode);
    return bounds;
  };
  for (const [width, height] of sizes) {
    await metrics(width, height);
    await checkHeader('normal');
    const geometry = await evaluate(`(() => {
      const workspace = document.querySelector('main');
      const result = document.querySelector('footer');
      const top = result.getBoundingClientRect().top;
      workspace.scrollTop = workspace.scrollHeight;
      const field = document.querySelector('#event').getBoundingClientRect();
      return { gap: Math.abs(result.getBoundingClientRect().bottom - innerHeight),
        visible: field.top >= 0 && field.bottom <= top,
        stable: top === result.getBoundingClientRect().top,
        overflow: Math.max(document.body.scrollWidth, workspace.scrollWidth) > innerWidth,
        columns: getComputedStyle(document.querySelector('#cards')).gridTemplateColumns.split(' ').length };
    })()`);
    assert.deepEqual(geometry, { gap: 0, visible: true, stable: true, overflow: false, columns: 5 }, `${width}x${height}`);
    const layout = await evaluate(`(() => {
      const cards = [...document.querySelectorAll('#cards li')];
      const dayGrids = [...document.querySelectorAll('.choices')];
      const rect = element => element.getBoundingClientRect();
      const closeEnough = (a,b) => Math.abs(a-b) < 0.1;
      return {
        threeColumns: dayGrids.every(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length === 3),
        dayNamesFit: dayGrids.flatMap(grid => [...grid.children]).every(button => {
          const range = document.createRange();
          range.selectNodeContents(button);
          return [...range.getClientRects()].every(text => text.left >= rect(button).left &&
            text.right <= rect(button).right && text.top >= rect(button).top && text.bottom <= rect(button).bottom);
        }),
        twoRows: new Set(cards.map(card => rect(card).top)).size === 2,
        evenCards: cards.every(card => {
          const base = cards[0];
          return closeEnough(rect(card).width, rect(base).width) && closeEnough(rect(card).height, rect(base).height);
        }),
        evenGaps: Array.from({length: 8}, (_, index) => index < 4 ? index : index + 1)
          .every(index => closeEnough(rect(cards[index + 1]).left - rect(cards[index]).right, 4)),
        namesFit: cards.every(card => {
          const name = card.querySelector('.boss-name');
          return rect(name).left >= rect(card).left && rect(name).right <= rect(card).right &&
            rect(name).height <= parseFloat(getComputedStyle(name).fontSize) + 0.1;
        }),
        symbolsFit: cards.every(card => {
          const area = card.querySelector('.weaknesses');
          const box = rect(area);
          const circles = [...area.querySelectorAll('.attribute-background')];
          return box.left >= rect(card).left && box.right <= rect(card).right &&
            box.bottom <= rect(card.querySelector('.boss-name')).top && circles.every((circle, index) => {
              const shape = rect(circle);
              if (shape.left < box.left - 0.1 || shape.right > box.right + 0.1 ||
                  shape.top < box.top - 0.1 || shape.bottom > box.bottom + 0.1) return false;
              return circles.slice(index + 1).every(other => {
                const second = rect(other);
                return Math.hypot(shape.x + shape.width/2 - second.x - second.width/2,
                  shape.y + shape.height/2 - second.y - second.height/2) >= (shape.width + second.width)/2 - 0.1;
              });
            });
        }),
      };
    })()`);
    assert.deepEqual(layout, {
      threeColumns: true, dayNamesFit: true, twoRows: true, evenCards: true, evenGaps: true, namesFit: true, symbolsFit: true
    }, `${width}x${height}`);
    console.log(`${width}x${height} passed`);
  }
  await metrics(390, 844);
  const baseInset = await evaluate("parseFloat(getComputedStyle(document.querySelector('footer')).paddingBottom)");
  await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } });
  assert.equal(await evaluate("parseFloat(getComputedStyle(document.querySelector('footer')).paddingBottom)"), baseInset + 34);
  assert.equal(await evaluate("document.querySelector('footer').getBoundingClientRect().bottom"), 844);
  assert.equal(await evaluate("document.querySelector('main').getBoundingClientRect().top"), 47);
  assert.equal(await evaluate(`(() => {
    document.querySelector('main').scrollTop = 0;
    return document.querySelector('.masthead').getBoundingClientRect().top;
  })()`), 57);
  await checkHeader('normal');
  console.log('iPhone safe-area values (emulated) passed');
  console.log('DAY 02 availability, clearing, retained selection, dialog, order and RESET passed');

  await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0 } });
  const mode = '#mode-switch';
  const popup = '#mode-popup';
  const lord = index => `#cards li:nth-child(${index + 1}) button`;
  const selectLord = id => click(lord(data.nightlords.findIndex(entry => entry.id === id)));
  const isHidden = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).hidden`);
  const isReverse = () => evaluate("document.querySelector('#mode-switch').getAttribute('aria-checked')");
  const capture = async file => {
    const directory = process.env.BOSS_FINDER_SCREENSHOTS;
    if (!directory) return;
    const screenshot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(directory, file), Buffer.from(screenshot.data, 'base64'));
  };
  const popupAnimation = `document.querySelector('${popup}').getAnimations()[0]`;
  const pausePopup = time => evaluate(`(() => {
    const animation = ${popupAnimation};
    animation.pause();
    animation.currentTime = ${time};
  })()`);
  const finishPopup = async () => {
    await evaluate(`void (${popupAnimation}).finish()`);
    for (let i = 0; i < 50 && !(await isHidden(popup)); i++) {
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.equal(await isHidden(popup), true);
  };
  const dimensions = selector => evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(selector)}), el => {
    const { width, height } = el.getBoundingClientRect();
    return [width, height];
  })`);
  const choices = group => evaluate(`Array.from(document.querySelectorAll('#reverse-${group} li'), el => [
    el.firstChild.textContent, el.classList.contains('unverified-choice')
  ])`);

  assert.equal(await isReverse(), 'false');
  assert.equal(await isHidden(popup), true);
  assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('#mode-popup img'),
    img => [img.complete, img.naturalWidth, img.naturalHeight])`), [[true, 512, 512], [true, 512, 512]]);
  await evaluate("document.querySelector('main').scrollTop = 0");
  await capture('01-normal.png');
  await click(day1(2));
  await click(day2(8));
  await change('#raid', 'omen');
  await change('#event', 'threat');
  await click(mode);
  assert.equal(await isReverse(), 'true');
  assert.equal(await status(), '夜の王を選択してください');
  assert.deepEqual(await choices('day1'), []);
  assert.deepEqual(await choices('day2'), []);
  assert.equal(await evaluate("document.querySelector('#reverse-event').textContent"), '');
  assert.equal(await evaluate("document.querySelector('#raid').getClientRects().length"), 0);
  assert.equal(await isHidden('#mode-reverse'), false);
  assert.match(await evaluate("document.querySelector('#mode-reverse p').textContent"), /夜の王から、出現し得るボスやイベントを確認します。/);
  const opacity = () => evaluate("Number(getComputedStyle(document.querySelector('#mode-popup')).opacity)");
  for (const [time, expectedOpacity] of [[0, 0], [90, .5], [180, 1], [2200, 1], [2290, .5]]) {
    await pausePopup(time);
    assert.ok(Math.abs(await opacity() - expectedOpacity) < .01, `popup opacity at ${time}ms`);
  }
  assert.equal(await evaluate(`(${popupAnimation}).effect.getTiming().duration`), 2380);
  await pausePopup(300);
  await capture('05-popup-reverse.png');
  await click(mode);
  assert.equal(await isHidden('#mode-normal'), false);
  assert.equal(await isHidden('#mode-reverse'), true);
  assert.match(await evaluate("document.querySelector('#mode-normal p').textContent"), /観測したボスやイベントから、夜の王を絞り込みます。/);
  await pausePopup(300);
  await capture('04-popup-normal.png');
  await click(mode);
  await click(mode);
  await click(mode);
  assert.equal(await isHidden('#mode-reverse'), false);
  await finishPopup();
  assert.equal(await evaluate("document.querySelector('#mode-popup').getClientRects().length"), 0);
  await capture('07-reverse-empty.png');

  for (const [index, { id }] of data.nightlords.entries()) {
    await click(lord(index));
    assert.equal(await evaluate("document.querySelectorAll('.boss-card[aria-pressed=true]').length"), 1);
    assert.equal(await evaluate(`document.querySelector('${lord(index)}').getAttribute('aria-pressed')`), 'true');
    assert.equal(await evaluate("document.querySelector('dialog').open"), false);
    assert.equal(await isHidden('#nameless-note'), id !== 'nameless');
    for (const [group, options] of Object.entries({ day1: data.day1, day2: data.day2, raid: data.raids, event: data.events })) {
      const expected = [];
      for (const [value, names] of Object.entries(options)) {
        const { candidates, unverifiedDetails } = findNightlords(data, { [group]: value });
        if (candidates.includes(id)) expected.push([Array.isArray(names) ? names[0] : names, Boolean(unverifiedDetails[id]?.length)]);
      }
      assert.deepEqual(await choices(group), expected, `${id} ${group}`);
      assert.equal(await evaluate(`document.querySelector('#reverse-${group} button') === null`), true);
      if (group === 'event' && !expected.length) {
        assert.equal(await evaluate("document.querySelector('#reverse-event').textContent"), '該当なし');
      }
      if (id === 'nameless') assert.equal(expected.length, { day1: 14, day2: 13, raid: 7, event: 1 }[group]);
    }
  }
  await selectLord('gladius');
  await capture('02-reverse.png');
  await selectLord('nameless');
  assert.deepEqual(await choices('raid'), ['忌み鬼', '知性の蟲', '兆し', '調律の魔物', '三つ首の獣', '霧の裂け目', '安寧者たち'].map(name => [name, false]));
  assert.deepEqual(await choices('event'), [['新たなる脅威', true]]);
  assert.equal(await evaluate("document.querySelector('#nameless-note').textContent"),
    'ナメレスは出現パターンが未解明のため、未検証の組み合わせを含みます。');
  await capture('03-nameless.png');
  await evaluate("document.querySelector('main').scrollTop = document.querySelector('main').scrollHeight");
  await capture('06-nameless-raid-event.png');
  await evaluate("document.querySelector('main').scrollTop = 0");
  await click(mode);
  assert.deepEqual(await evaluate(`[
    document.querySelector('${day1(2)}').getAttribute('aria-pressed'),
    document.querySelector('${day2(8)}').getAttribute('aria-pressed'),
    document.querySelector('#raid').value, document.querySelector('#event').value]`), ['true', 'true', 'omen', 'threat']);
  await finishPopup();
  await click('#reset');
  assert.equal(await isHidden(popup), true);
  assert.equal(await isReverse(), 'false');
  await click(mode);
  assert.equal(await isHidden('#nameless-note'), false);
  await finishPopup();
  await click('#reset');
  assert.equal(await isHidden(popup), true);
  assert.equal(await isReverse(), 'true');
  assert.equal(await isHidden('#nameless-note'), true);
  assert.equal(await status(), '夜の王を選択してください');
  await click(mode);
  await click(day1(2));
  await change('#raid', 'omen');
  await click(mode);
  await selectLord('nameless');
  await click('#reset');
  await click(mode);
  assert.equal(await evaluate("document.querySelector('#raid').value"), 'omen');
  assert.equal(await evaluate(`document.querySelector('${day1(2)}').getAttribute('aria-pressed')`), 'true');

  for (const [width, height] of [[320,568],[375,667],[390,844],[430,932],[844,390]]) {
    await metrics(width, height);
    const panels = await dimensions('.days .panel');
    const tiles = await dimensions('#day1 button:first-child, #day2 button:first-child');
    const footer = () => evaluate(`(() => {
      const { top, bottom } = document.querySelector('footer').getBoundingClientRect();
      return [top, bottom];
    })()`);
    const footerBounds = await footer();
    assert.equal(footerBounds[1], height);
    await click(mode);
    assert.equal(await isHidden('#reverse-guide'), false);
    assert.deepEqual(await dimensions('.days, .reverse-event-panel'), [[0, 0], [0, 0]]);
    assert.deepEqual(await footer(), footerBounds);
    for (const id of ['gladius', 'nameless', 'straghess', 'gladius']) {
      await selectLord(id);
      assert.equal(await isHidden('#reverse-guide'), true);
      assert.deepEqual(await footer(), footerBounds);
      assert.deepEqual((await dimensions('.days .panel')).map(([w]) => w), panels.map(([w]) => w));
      assert.deepEqual(await dimensions('.reverse-days li:first-child'), tiles);
      const layout = await evaluate(`(() => {
        const rect = el => el.getBoundingClientRect();
        const grids = [...document.querySelectorAll('.reverse-days')];
        const note = document.querySelector('#nameless-note');
        const beforeEvents = note.hidden ? grids[1].parentElement : note;
        return {
          grids: grids.map(grid => [
            grid.children.length,
            rect(grid).height,
            rect(grid.parentElement).bottom - rect(grid.lastElementChild).bottom
          ]),
          eventGap: rect(document.querySelector('.reverse-event-panel')).top - rect(beforeEvents).bottom,
          noteGap: note.hidden ? null : rect(note).top - rect(grids[1].parentElement).bottom,
          overflow: Math.max(document.body.scrollWidth, document.querySelector('main').scrollWidth) > innerWidth
        };
      })()`);
      for (const [count, gridHeight, bottomPadding] of layout.grids) {
        assert.equal(gridHeight, Math.ceil(count / 3) * 46 - 4);
        assert.equal(bottomPadding, 10);
      }
      assert.equal(layout.eventGap, 8);
      assert.equal(layout.noteGap, id === 'nameless' ? 6 : null);
      assert.equal(layout.overflow, false);
    }
    assert.equal(await evaluate(`(() => {
      const rect = el => el.getBoundingClientRect();
      const fits = ['.header-daphne .reverse-only', '#mode-switch', '#reset'].map(s => rect(document.querySelector(s)));
      return fits[0].right <= fits[1].left && fits[1].right <= fits[2].left &&
        fits[2].right <= innerWidth && fits[1].width >= 44 && fits[1].height >= 44 &&
        document.querySelector('main').scrollWidth <= innerWidth &&
        [...document.querySelectorAll('.reverse-days')].every(grid =>
          [...grid.children].every((el, i, items) => {
            if (!i) return rect(el).left === rect(grid).left && rect(el).top === rect(grid).top;
            if (i % 3 === 0) return rect(el).left === rect(grid).left && rect(el).top > rect(items[i - 1]).top;
            return rect(el).left > rect(items[i - 1]).right && rect(el).top === rect(items[i - 1]).top;
          }));
    })()`), true, `${width}x${height} reverse layout`);
    await click('#reset');
    await click(mode);
    assert.deepEqual(await dimensions('.days .panel'), panels);
    assert.deepEqual(await footer(), footerBounds);
  }
  for (const [width, height] of sizes) {
    await metrics(width, height);
    const initial = await checkHeader('normal');
    for (const next of ['reverse', 'normal', 'reverse', 'normal']) {
      await click(mode);
      assert.deepEqual(await checkHeader(next), initial, `${width}x${height} ${next}`);
    }
    await finishPopup();
  }
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await click(mode);
  await pausePopup(90);
  assert.equal(await opacity(), 1);
  await finishPopup();
  console.log('Reverse candidates for all 10 Nightlords, Nameless, mode state, RESET, popup timing and compact layout passed');
} finally {
  clearTimeout(timeout);
  browser.kill();
  if (browser.exitCode === null && browser.signalCode === null) await once(browser, 'exit');
  rmSync(browserProfile, { recursive: true, force: true });
}
