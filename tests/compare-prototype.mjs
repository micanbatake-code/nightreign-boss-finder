import { readFileSync } from 'node:fs';
import { findNightlords as before } from '../audit/step03/engine.mjs';
import { findNightlords as after } from '../engine.mjs';

const load = file => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const step03 = load('../audit/step03/boss-data.json');
const step04 = load('../boss-data.json');
const counts = {
  inputs: 0, changedCandidates: 0, added: 0, removed: 0, changedStatus: 0, changedUnverified: 0, clearedUnverified: 0, newlyUnverified: 0
};

for (const day1 of ['', ...Object.keys(step04.day1)]) {
  for (const day2 of ['', ...Object.keys(step04.day2)]) {
    for (const raid of ['', ...Object.keys(step04.raids)]) {
      for (const event of ['', 'unknown', ...Object.keys(step04.events)]) {
        const input = { day1, day2, raid, event };
        const previous = before(step03, input);
        const current = after(step04, input);
        counts.inputs++;
        if (previous.status !== current.status) counts.changedStatus++;
        if (previous.status === 'incomplete' && current.status !== 'incomplete') counts.clearedUnverified++;
        if (previous.status !== 'incomplete' && current.status === 'incomplete') counts.newlyUnverified++;
        if (previous.unverified.join(',') !== current.unverified.join(',')) counts.changedUnverified++;
        if (previous.candidates.join(',') !== current.candidates.join(',')) counts.changedCandidates++;
        counts.added += current.candidates.filter(id => !previous.candidates.includes(id)).length;
        counts.removed += previous.candidates.filter(id => !current.candidates.includes(id)).length;
      }
    }
  }
}
console.log(JSON.stringify(counts, null, 2));
