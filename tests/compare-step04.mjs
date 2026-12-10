import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as current from '../engine.mjs';

const baselinePath = process.argv[2];
assert.ok(baselinePath, 'Usage: node tests/compare-step04.mjs /path/to/boss-finder-step04');
const previous = await import(pathToFileURL(resolve(baselinePath, 'engine.mjs')));
const previousBytes = readFileSync(resolve(baselinePath, 'boss-data.json'));
const currentBytes = readFileSync(new URL('../boss-data.json', import.meta.url));
assert.deepEqual(previousBytes, currentBytes, 'Original decision data is byte-identical');
assert.deepEqual(readFileSync(resolve(baselinePath, 'engine.mjs')), readFileSync(new URL('../engine.mjs', import.meta.url)),
  'Original engine is byte-identical');
const data = JSON.parse(currentBytes);
const firstDays = ['', ...Object.keys(data.day1)];
let inputs = 0;
for (const day1 of firstDays) {
  assert.deepEqual(current.dayTwoAvailability(data, day1), previous.dayTwoAvailability(data, day1), { day1 });
  for (const day2 of ['', ...Object.keys(data.day2)])
    for (const raid of ['', ...Object.keys(data.raids)])
      for (const event of ['', 'unknown', ...Object.keys(data.events)]) {
        const input = { day1, day2, raid, event };
        assert.deepEqual(current.findNightlords(data, input), previous.findNightlords(data, input), input);
        inputs++;
      }
}
console.log(`STEP 04 = STEP 05 · 判定全 ${inputs} 入力、DAY 02 可否 ${firstDays.length * Object.keys(data.day2).length} 件`);
