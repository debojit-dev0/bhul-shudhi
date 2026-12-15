// The PS-03 demo story, end to end, on the offline store (no key needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.MEMORY_BACKEND = 'local';
process.env.LOCAL_STORE_PERSIST = '0';
delete process.env.ANTHROPIC_API_KEY;
const { default: app } = await import('../src/server/server.js');

const srv = app.listen(0);
const base = `http://localhost:${srv.address().port}`;
test.after(() => srv.close());

async function call(path, { cookie, method = 'GET', body } = {}) {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json(), setCookie: r.headers.get('set-cookie') };
}
const login = async (role, student) => (await call('/api/login', { method: 'POST', body: { role, student } })).setCookie.split(';')[0];

test('wrong answer -> next session aims at it -> two right answers -> mastered and retired', async () => {
  const c = await login('student', 'asha');
  let n = await call('/api/next', { cookie: c });
  assert.equal(n.json.plan.reason, 'new-topic');
  assert.equal(n.json.question.id, 'f-add-1');
  assert.match(n.json.memoryUsed.briefing, /Nothing is known/);

  // 1/3 + 1/4 = 2/7: adds the denominators
  const wrong = await call('/api/answer', { cookie: c, method: 'POST', body: { questionId: 'f-add-1', optionId: 'a', reasoning: 'I added the tops and the bottoms' } });
  assert.equal(wrong.json.right, false);
  assert.match(wrong.json.misconception, /denominators/);

  await call('/api/clock', { method: 'POST', body: { days: 4 } });   // days later
  n = await call('/api/next', { cookie: c });
  assert.equal(n.json.plan.reason, 'probe');
  assert.equal(n.json.plan.misconceptionId, 'frac-add-denominators');
  assert.match(n.json.opening, /added the tops and the bottoms/);   // the student's own words come back
  assert.match(n.json.memoryUsed.briefing, /added the tops/);

  let r = await call('/api/answer', { cookie: c, method: 'POST', body: { questionId: n.json.question.id, optionId: n.json.question.options.find((o) => ['7/10', '5/6'].includes(o.text)).id } });
  assert.equal(r.json.right, true); assert.equal(r.json.mastered, null);
  n = await call('/api/next', { cookie: c });
  assert.equal(n.json.plan.misconceptionId, 'frac-add-denominators');
  r = await call('/api/answer', { cookie: c, method: 'POST', body: { questionId: n.json.question.id, optionId: n.json.question.options.find((o) => ['7/10', '5/6'].includes(o.text)).id } });
  assert.match(r.json.mastered, /denominators/);

  for (let i = 0; i < 6; i++) {   // retired: it never comes back as a probe, and no fraction-adding question is asked
    n = await call('/api/next', { cookie: c });
    assert.notEqual(n.json.plan?.misconceptionId, 'frac-add-denominators');
    assert.ok(n.json.done || !n.json.question.id.startsWith('f-add'));
    if (n.json.done) break;
    await call('/api/answer', { cookie: c, method: 'POST', body: { questionId: n.json.question.id, optionId: 'a' } });
  }
});

test('teacher sees the most common mistakes; students cannot see the teacher view', async () => {
  const s = await login('student', 'rahim');
  await call('/api/answer', { cookie: s, method: 'POST', body: { questionId: 'f-add-1', optionId: 'a', reasoning: 'bottoms added' } });
  const s2 = await login('student', 'priya');
  await call('/api/answer', { cookie: s2, method: 'POST', body: { questionId: 'f-add-2', optionId: 'b', reasoning: 'same here' } });
  assert.equal((await call('/api/teacher', { cookie: s })).status, 401);
  const t = await login('teacher');
  const rep = (await call('/api/teacher?lang=bn', { cookie: t })).json;
  assert.equal(rep.common[0].id, 'frac-add-denominators');
  assert.deepEqual(rep.common[0].active.sort(), ['Priya Ghosh', 'Rahim Sheikh']);
  assert.ok(rep.plan.length > 0);
});

test('one memory space per student, and forget erases it', async () => {
  const a = await login('student', 'sourav'), b = await login('student', 'mitali');
  await call('/api/answer', { cookie: a, method: 'POST', body: { questionId: 'a-sq-1', optionId: 'a', reasoning: 'sourav-only reasoning' } });
  const mb = (await call('/api/memory', { cookie: b })).json;
  assert.equal(mb.space, 'student_mitali');
  assert.doesNotMatch(JSON.stringify(mb), /sourav-only/);
  assert.equal((await call('/api/memory', { cookie: a, method: 'DELETE' })).json.forgotten, true);
  assert.equal((await call('/api/progress', { cookie: a })).json.answered.length, 0);
});
