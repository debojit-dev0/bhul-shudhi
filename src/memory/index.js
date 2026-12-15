// memory.js: the ONLY module that talks to Geniffy (server side). The key is read from
// GENIFFY_API_KEY by the SDK and never leaves the server.
//
// Public surface the rest of the app uses:
//   spaceFor(studentId)                      -> the student's own space name
//   recall(studentId, cue)                   -> briefing(cue) text for the tutor prompt
//   remember(studentId, attempt)             -> save one attempt (reasoning + date)
//   forget(studentId)                        -> forget the whole space (and its counters space)
// (ledger counters are app-side files)
// plus: master() (correct), readLedger/writeLedger, whatDoYouRemember, shared syllabus helpers, listStudentSpaces.
import { Geniffy } from 'geniffy';
import { localClient } from './local.js';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';

export const SHARED_SPACE = process.env.BATCH_SPACE || 'batch_class10_a';
export const STUDENT_PREFIX = 'student_';
const EMPTY = 'Nothing is known about this student yet.';

const useGeniffy = process.env.MEMORY_BACKEND === 'geniffy' ||
  (process.env.MEMORY_BACKEND !== 'local' && !!process.env.GENIFFY_API_KEY);
export const backend = useGeniffy ? 'geniffy' : 'local';

// One shared client per process. Memory methods are only ever called on a bound space.
const client = useGeniffy ? new Geniffy() : null;
const mem = (space) => client.space(space);

function logErr(where, err) {
  // X-Request-ID finds the call on the Requests page in the Geniffy app.
  console.error(`[geniffy] ${where} failed: ${err?.message ?? err}${err?.requestId ? ` (request id ${err.requestId})` : ''}`);
}

// ---- the four functions ----------------------------------------------------------------
export function spaceFor(studentId) {
  if (!/^[a-z0-9_.-]+$/i.test(String(studentId ?? ''))) throw new TypeError('bad student id');
  return `${STUDENT_PREFIX}${studentId}`;   // id comes from our own sign-in, never the request body
}

export async function recall(studentId, cue) {
  const space = spaceFor(studentId);
  try {
    const out = useGeniffy ? await mem(space).briefing({ cue }) : await localClient.briefing(space, cue);
    return (out && out.trim()) || EMPTY;
  } catch (e) { logErr('briefing', e); return EMPTY; }
}

// attempt: { name, content, title, labels, saidAt }: the student's own words. Returns { sourceId }.
export async function remember(studentId, attempt) {
  const space = spaceFor(studentId);
  if (!useGeniffy) { const r = await localClient.add(space, { ...attempt, text: attempt.content }); return { sourceId: r.id }; }
  try {
    // Geniffy refuses a said_at in the future (the demo clock can skip ahead); the date stays in the note text.
    const saidAt = attempt.saidAt && new Date(attempt.saidAt) <= new Date() ? attempt.saidAt : undefined;
    const src = await mem(space).memories.add({ messages: [{ role: 'user', name: attempt.name, content: attempt.content }], title: attempt.title, labels: attempt.labels, saidAt });
    return { sourceId: src.id };
  } catch (e) { logErr('memories.add', e); throw e; }
}

export async function forget(studentId) {
  const space = spaceFor(studentId);
  memLedgers.delete(studentId);
  if (!volatile) await rm(ledgerFile(studentId), { force: true });
  if (!useGeniffy) return localClient.forget(space);
  try { await client.forgetSpace(space); await client.forgetSpace(stateSpace(studentId)).catch(() => {}); }
  catch (e) { logErr('forgetSpace', e); throw e; }
}

// ---- mastered mistake: correct(), earlier note stays in Geniffy's history -----------------
// Finds the memory learned from the first wrong-answer note and corrects it.
export async function master(studentId, { sourceId, searchText, correction }) {
  const space = spaceFor(studentId);
  try {
    if (!useGeniffy) {
      const hit = (await localClient.search(space, searchText, 1))[0];
      return hit ? { ...(await localClient.correct(space, hit.id, correction)), memoryId: hit.id } : { corrected: false };
    }
    const m = mem(space);
    if (sourceId) await m.sources.wait(sourceId, { timeout: 55 }).catch(() => {});  // learning takes up to a minute
    const hits = await m.search(searchText, { limit: 3 });
    if (!hits.length) return { corrected: false, reason: 'not learned yet' };
    const res = await m.memories.correct(hits[0].id, correction);
    return { corrected: !!res.corrected, memoryId: hits[0].id };
  } catch (e) { logErr('correct', e); return { corrected: false, reason: String(e?.message ?? e) }; }
}

// ---- exact mastery ledger: app-side state (streak counters), NOT sent to Geniffy ------------
// Live testing showed Geniffy learns a ledger file as facts ("streak is 0") and surfaces them in
// briefings, where they go stale. Geniffy keeps the narrative memory; counters live here.
const STATE_DIR = new URL('../../.state/', import.meta.url);
const ledgerFile = (id) => new URL(`ledger-${spaceFor(id)}.json`, STATE_DIR);
const volatile = process.env.LOCAL_STORE_PERSIST === '0';   // tests: keep ledgers in memory
const memLedgers = new Map();
// On the Geniffy backend the counters live in their own space (state_<id>), so they never reach the
// student's briefings and the app is stateless (works on serverless hosts).
const stateSpace = (id) => `state_${spaceFor(id).slice(STUDENT_PREFIX.length)}`;
export async function readLedger(studentId) {
  if (useGeniffy) {
    try {
      const f = await mem(stateSpace(studentId)).files.get('/ledger.json');
      return f?.text ? JSON.parse(f.text) : null;
    } catch (e) {
      if (e?.status === 404 || e?.name === 'NotFoundError') return null;
      logErr('files.get', e); throw e;
    }
  }
  if (volatile) return memLedgers.get(studentId) ?? null;
  try { return JSON.parse(await readFile(ledgerFile(studentId), 'utf8')); } catch { return null; }
}
export async function writeLedger(studentId, ledger) {
  if (useGeniffy) {
    try { await mem(stateSpace(studentId)).files.put('/ledger.json', JSON.stringify(ledger)); }
    catch (e) { logErr('files.put', e); throw e; }
    return;
  }
  if (volatile) return void memLedgers.set(studentId, structuredClone(ledger));
  await mkdir(STATE_DIR, { recursive: true });
  await writeFile(ledgerFile(studentId), JSON.stringify(ledger));
}

// ---- "What do you remember?" ----------------------------------------------------------
export async function whatDoYouRemember(studentId) {
  const space = spaceFor(studentId);
  const q = 'What mistakes does this student make, why, and which are mastered?';
  try { return useGeniffy ? await mem(space).context(q) : await localClient.context(space, q); }
  catch (e) { logErr('context', e); return EMPTY; }
}

// ---- shared batch space: syllabus uploaded once with add_file ------------------------------
export async function addSyllabus(buffer, filename) {
  if (!useGeniffy) return localClient.addFile(SHARED_SPACE, buffer, filename);
  try { return await mem(SHARED_SPACE).memories.addFile(buffer, { filename, labels: { kind: 'syllabus' }, externalId: `syllabus-${filename}` }); }
  catch (e) { logErr('addFile', e); throw e; }
}
export async function recallSyllabus(cue) {
  try {
    if (!useGeniffy) return (await localClient.briefing(SHARED_SPACE, cue)) || '';
    return (await mem(SHARED_SPACE).briefing({ cue })) || '';
  } catch (e) { logErr('syllabus briefing', e); return ''; }
}

// ---- teacher view: which students exist -------------------------------------------------
export async function listStudentSpaces() {
  try {
    const rows = useGeniffy ? (await client.spaces()).map((r) => r.space) : await localClient.spaces();
    return rows.filter((s) => s.startsWith(STUDENT_PREFIX)).map((s) => s.slice(STUDENT_PREFIX.length));
  } catch (e) { logErr('spaces', e); return []; }
}
