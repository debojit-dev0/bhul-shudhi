// Seeds TEST data only: a few synthetic students with dated mistakes, through the same code path the app uses.
import * as memory from '../src/memory/index.js';
import { recordAnswer } from '../src/server/tutor.js';
import { readFile } from 'node:fs/promises';

const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const S = [
  ['rahim', [['f-add-1', 'a', 'jog korlam upor niche', 6], ['i-neg-1', 'a', 'minus minus e minus hoy', 5]]],
  ['priya', [['f-add-1', 'a', 'I added the bottoms too', 6], ['a-sq-1', 'a', 'squared each part', 4]]],
  ['sourav', [['f-big-1', 'a', '5 is bigger so 1/5 is bigger', 7], ['f-add-1', 'a', '3+4 = 7 and 1+1 = 2', 3]]],
  ['mitali', [['a-sq-1', 'a', 'x square plus 3 square', 5]]],
];
console.log('memory backend:', memory.backend);
await memory.addSyllabus(await readFile(new URL('../data/syllabus.md', import.meta.url)), 'syllabus.md');
for (const [id, attempts] of S) for (const [questionId, optionId, reasoning, ago] of attempts) {
  const opt = (await import('../src/server/content.js')).questionById(questionId).options.find((o) => o.misconception);
  await recordAnswer(id, { questionId, optionId: opt.id, reasoning, date: day(ago) });
  console.log('seeded', id, questionId);
}
console.log('done. Sign in as Asha for the live demo; the teacher view now shows a batch.');
