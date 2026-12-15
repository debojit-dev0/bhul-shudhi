// Runs only with a real key: write a note, wait for learning, check the briefing finds it, erase the test space.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Geniffy } from 'geniffy';

test('Geniffy round trip', { skip: !process.env.GENIFFY_API_KEY && 'GENIFFY_API_KEY not set', timeout: 120000 }, async () => {
  const client = new Geniffy();
  const space = `test_student_${Date.now()}`;
  const mem = client.space(space);
  try {
    const src = await mem.memories.add({ text: 'Test student adds the denominators when adding 1/3 + 1/4, and wrote: "I added the bottoms too".', labels: { kind: 'attempt' } });
    await mem.sources.wait(src.id);
    let b = '';
    for (let i = 0; i < 12 && !/denominator/i.test(b); i++) {   // learning can take up to a minute
      b = await mem.briefing({ cue: 'adding fractions denominators' });
      if (!/denominator/i.test(b)) await new Promise((r) => setTimeout(r, 5000));
    }
    assert.match(b, /denominator/i);
  } finally { await client.forgetSpace(space); }
});
