import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dayTwoAvailability, findNightlords } from '../engine.mjs';

const data = JSON.parse(readFileSync(new URL('../boss-data.json', import.meta.url)));
const judge = inputs => findNightlords(data, inputs);
const cases = [
  ['初期表示', {}, 'initial', data.nightlords.map(lord => lord.id)],
  ['DAY 01のみ', { day1: 'demihumans' }, 'ready', ['gladius', 'nameless']],
  ['DAY 02のみ', { day2: 'ancient' }, 'ready', ['edele', 'nameless']],
  ['DAY 02のみ・DLC', { day2: 'artorias' }, 'single', ['straghess']],
  ['日程・ナメレス確認済み', { day1: 'hunter', day2: 'omen' }, 'ready', ['gladius', 'nameless']],
  ['日程・ナメレスのみ確認済み', { day1: 'demihumans', day2: 'ancient' }, 'single', ['nameless']],
  ['日程・ナメレス未検証', { day1: 'hunter', day2: 'sentinel' }, 'incomplete', ['gladius', 'nameless']],
  ['未検証の1候補', { day1: 'hunter', day2: 'wyrm' }, 'incomplete', ['nameless']],
  ['DLC日程', { day1: 'wounded', day2: 'prince' }, 'single', ['balancers']],
  ['DLC日程の不一致', { day1: 'wounded', day2: 'lion' }, 'conflict', []],
  ['通常襲撃', { raid: 'omen' }, 'ready', ['edele', 'gnoster', 'nameless', 'straghess']],
  ['DLC襲撃', { raid: 'fog' }, 'ready', data.nightlords.map(lord => lord.id)],
  ['イベント', { event: 'faction' }, 'ready', ['gladius', 'maris', 'fulghor']],
  ['イベント不明・大空洞の例外を保留', { day1: 'hunter', day2: 'omen', event: 'unknown' }, 'incomplete', ['gladius', 'nameless']],
  ['イベント不明・例外候補', { event: 'unknown' }, 'incomplete', data.nightlords.map(lord => lord.id)],
  ['地変未入力の大空洞例外', { day1: 'cavalry', day2: 'nox', event: 'threat' }, 'incomplete', ['fulghor', 'nameless']],
  ['別表のリブラ日程を採用', { day1: 'freja', day2: 'godskin', event: 'frenzy' }, 'single', ['libra']],
  ['DLCと突発イベントの不一致', { day1: 'wounded', event: 'faction' }, 'conflict', []],
  ['日程と襲撃の組み合わせ', { day1: 'cavalry', day2: 'remote', raid: 'pest' }, 'single', ['nameless']],
  ['既知イベントでナメレスを除外', { day1: 'hunter', day2: 'omen', event: 'meteor' }, 'single', ['gladius']],
  ['新たなる脅威・既知と異なる先発ボス', { day1: 'hunter', day2: 'omen', event: 'threat' }, 'incomplete', ['gladius', 'nameless']],
  ['大空洞の発生報告・グラディウス', { day1: 'hunter', day2: 'sentinel', event: 'threat' }, 'incomplete', ['gladius', 'nameless']],
  ['異なる通常日程のカリゴを保留', { day1: 'smelter', day2: 'godskin', raid: 'beast' }, 'incomplete', ['caligo', 'nameless']],
  ['別表のグノスター日程を採用', { day1: 'smelter', day2: 'wyrm', event: 'tower' }, 'single', ['gnoster']],
  ['別表のカリゴ日程を採用', { day1: 'spirit', day2: 'draconic', event: 'mausoleum' }, 'single', ['caligo']],
  ['詳細表にないエデレのペアは追加しない', { day1: 'freja', day2: 'remote', event: 'meteor' }, 'conflict', []],
  ['詳細表にないフルゴールのペアは追加しない', { day1: 'cavalry', day2: 'king', event: 'faction' }, 'conflict', []],
  ['貪食ドラゴンと僻地の宿将の別表を採用', { day1: 'gaping', day2: 'remote' }, 'ready', ['edele', 'fulghor', 'nameless']],
  ['詳細表にないミミズ顔のペアは追加しない', { day1: 'worm', day2: 'hippo', event: 'meteor' }, 'conflict', []],
  ['通常とDLCの日程混在', { day1: 'hunter', day2: 'mohg' }, 'conflict', []],
  ['DLC襲撃・同名標的を残す', { day1: 'wounded', raid: 'balancers' }, 'single', ['balancers']],
  ['DAY 01の確認済みDLC追加日程', { day1: 'cavalry', day2: 'hippo' }, 'ready', ['edele', 'nameless']],
  ['ナメレスのみの記録にDLC夜ボスを混ぜない', { day2: 'lion', event: 'threat' }, 'single', ['straghess']],
  ['山嶺・亜人からナメレス除外', { day1: 'demihumans', terrain: 'summit' }, 'single', ['gladius']],
  ['ノクラテオ・亜人からナメレス除外', { day1: 'demihumans', terrain: 'noklateo' }, 'single', ['gladius']],
  ['山嶺・鈴玉からナメレス除外', { day1: 'hunter', terrain: 'summit' }, 'single', ['gladius']],
  ['腐れ森・鈴玉からナメレス除外', { day1: 'hunter', terrain: 'rottingWoods' }, 'single', ['gladius']],
  ['ノクラテオ・鈴玉は除外条件の対象外', { day1: 'hunter', terrain: 'noklateo' }, 'ready', ['gladius', 'nameless']],
  ['大空洞では隕石なし', { terrain: 'greatHollow', event: 'meteor' }, 'conflict', []],
  ['大空洞では歩く霊廟なし', { terrain: 'greatHollow', event: 'mausoleum' }, 'conflict', []],
  ['大空洞では安寧者たち襲撃なし', { terrain: 'greatHollow', raid: 'balancers' }, 'conflict', []],
  ['大空洞以外の新たなる脅威', { terrain: 'summit', event: 'threat' }, 'ready', ['edele', 'fulghor', 'balancers', 'straghess']],
  ['DLC無効の標的', { dlc: false }, 'ready', data.nightlords.slice(0, 8).map(lord => lord.id)],
  ['DLC無効の襲撃', { raid: 'fog', dlc: false }, 'conflict', []],
  ['DLC無効の夜ボス', { day2: 'prince', dlc: false }, 'conflict', []],
  ['DLC無効の大空洞', { terrain: 'greatHollow', dlc: false }, 'conflict', []],
  ['DLC有効だけでは標的を絞らない', { dlc: true }, 'initial', data.nightlords.map(lord => lord.id)],
  ['兆し襲撃・戦場の宿将のグノスターは未検証', { day1: 'commander', raid: 'augur' }, 'incomplete', ['gnoster', 'nameless']],
  ['兆し襲撃・ティビアのグノスターは未検証', { day1: 'mariner', raid: 'augur' }, 'incomplete', ['gnoster', 'caligo', 'nameless']],
  ['兆し襲撃・百足と竜人兵のグノスターは資料に明記', { day1: 'centipede', day2: 'nox', raid: 'augur' }, 'incomplete', ['gnoster', 'nameless']],
  ['兆し襲撃・爛れた樹霊と竜ツリのグノスターは資料に明記', { day1: 'spirit', day2: 'draconic', raid: 'augur' }, 'incomplete', ['gnoster', 'caligo', 'nameless']],
  ['DLC無効・追加報告のエデレは未検証', { day1: 'cavalry', day2: 'hippo', dlc: false }, 'incomplete', ['edele', 'nameless']],
  ['DLC無効・追加報告と異なる通常日程', { day1: 'cavalry', day2: 'remote', dlc: false }, 'ready', ['edele', 'fulghor', 'nameless']],
  ['襲撃と突発の不一致', { raid: 'fog', event: 'unknown' }, 'conflict', []],
];
for (const [name, inputs, status, candidates] of cases) {
  test(name, () => {
    const result = judge(inputs);
    assert.equal(result.status, status);
    assert.deepEqual(result.candidates, candidates);
    assert.equal(result.unverified.length > 0, status === 'incomplete');
  });
}

test('選択肢数と参照整合性', () => {
  for (const [field, count] of Object.entries({ day1: 18, day2: 17, raids: 7, events: 6, nightlords: 10 })) {
    assert.equal(Object.keys(data[field]).length, count);
  }
  assert.equal(new Set(data.nightlords.map(lord => lord.id)).size, 10);
  for (const lord of data.nightlords) {
    for (const nights of [lord.nights, lord.dlcObservedNights ?? {}]) {
      for (const [day1, day2] of Object.entries(nights)) {
        assert.ok(Object.hasOwn(data.day1, day1));
        assert.ok(day2.every(id => Object.hasOwn(data.day2, id)));
      }
    }
    assert.ok(lord.raids.every(id => Object.hasOwn(data.raids, id)));
    assert.ok(lord.events.every(id => Object.hasOwn(data.events, id)));
    assert.ok(Object.keys(data.eventExceptions).every(id => Object.hasOwn(data.events, id)));
  }
});

test('候補に残した根拠不足の項目を返す', () => {
  const { unverifiedDetails } = judge({ day1: 'hunter', day2: 'wyrm', event: 'threat' });
  assert.deepEqual(unverifiedDetails, { nameless: ['namelessPair', 'threatTerrain', 'threatReport'] });
});

test('同一データで入力を空に戻すと初期状態が再現される', () => {
  const initial = judge({});
  judge({ day1: 'gargoyle', day2: 'dancer', raid: 'omen' });
  assert.deepEqual(judge({ day1: '', day2: '', raid: '', event: '' }), initial);
});

test('襲撃対応の相違を区別し、別表で照合できる例は未検証から外す', () => {
  assert.deepEqual(judge({ day1: 'commander', day2: 'nox', raid: 'augur' }).unverifiedDetails.gnoster, ['augurJointCoverage']);
  assert.ok(!judge({ day1: 'centipede', day2: 'nox', raid: 'augur' }).unverified.includes('gnoster'));
  assert.ok(!judge({ day1: 'spirit', day2: 'draconic', raid: 'augur' }).unverified.includes('gnoster'));
  assert.deepEqual(judge({ day1: 'spirit', day2: 'wyrm', raid: 'augur' }).unverifiedDetails.gnoster, ['augurJointReport']);
});

test('通常のDAY 01ではナメレスの省略を未検証理由にしない', () => {
  for (const day1 of Object.keys(data.day1).filter(id => !data.dlcDay1.includes(id))) {
    const result = judge({ day1 });
    assert.ok(result.candidates.includes('nameless'), day1);
    assert.ok(!result.unverified.includes('nameless'), day1);
  }
});

test('大空洞の確認例と、地変だけが未入力の場合を区別', () => {
  const input = { day1: 'cavalry', day2: 'nox', event: 'threat' };
  assert.deepEqual(judge(input).unverifiedDetails, { nameless: ['threatTerrain'] });
  assert.deepEqual(judge({ ...input, terrain: 'greatHollow' }).unverifiedDetails, {});
  assert.deepEqual(judge({ ...input, terrain: 'summit' }).candidates, ['fulghor']);
});

test('備考の誤記を接ぎ木＋神肌の別標的として採用しない', () => {
  const input = { day1: 'grafted', day2: 'godskin' };
  assert.deepEqual(judge(input).candidates, ['maris', 'caligo', 'nameless']);
  assert.deepEqual(judge({ ...input, event: 'faction' }).candidates, ['maris']);
});

test('DAY 02を通常、未検証、選択不可に分け、未選択時は全件を開放', () => {
  const options = dayTwoAvailability(data, 'hunter');
  assert.equal(options.omen, 'available');
  assert.equal(options.sentinel, 'available', '確認済みの通常標的が1体いれば通常表示');
  assert.equal(options.wyrm, 'unverified', 'ナメレスの未掲載ペアを選択可能にする');
  assert.equal(options.mohg, 'unavailable');
  assert.equal(dayTwoAvailability(data, 'wounded').prince, 'available');
  assert.equal(dayTwoAvailability(data, 'wounded').omen, 'unavailable');
  assert.deepEqual(Object.keys(options), Object.keys(data.day2));
  assert.ok(Object.values(dayTwoAvailability(data, '')).every(value => value === 'available'));
});

test('DLC襲撃は鈴玉狩りと忌み鬼の「全て」の対象に含めない', () => {
  const input = { day1: 'hunter', day2: 'omen' };
  assert.deepEqual(judge({ ...input, raid: 'omen' }).candidates, ['nameless']);
  assert.deepEqual(judge({ ...input, raid: 'tricephalos' }).candidates, ['gladius', 'nameless']);
});

test('未検証理由のID・分類・テキストが全て定義されている', () => {
  const ids = new Set();
  for (const day1 of ['', ...Object.keys(data.day1)])
    for (const day2 of ['', ...Object.keys(data.day2)])
      for (const raid of ['', ...Object.keys(data.raids)])
        for (const event of ['', 'unknown', ...Object.keys(data.events)])
          for (const reasons of Object.values(judge({ day1, day2, raid, event }).unverifiedDetails))
            for (const id of reasons) ids.add(id);
  ids.add(judge({ day1: 'cavalry', day2: 'hippo', dlc: false }).unverifiedDetails.edele[0]);
  assert.deepEqual([...ids].sort(), Object.keys(data.unverifiedReasons).sort());
  for (const { category, text } of Object.values(data.unverifiedReasons)) assert.ok(category && text);
});
