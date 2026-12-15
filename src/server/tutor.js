// Tutor logic: plans the next question from the student's remembered mistakes, records
// attempts, and retires a misconception after MASTER_AFTER right answers in a row.
import { MISCONCEPTIONS, QUESTIONS, TOPICS, questionById, questionsFor } from './content.js';
import * as memory from '../memory/index.js';
import { openingLine } from './llm.js';

export const MASTER_AFTER = 2;
export const ROSTER = {
  asha: 'Asha Das', rahim: 'Rahim Sheikh', priya: 'Priya Ghosh', sourav: 'Sourav Mondal', mitali: 'Mitali Roy',
};

// Demo clock so "days later" can be shown without waiting.
// The offset is per request (kept in a cookie by the server), so the app stays stateless.
export const clampDays = (d) => Math.max(0, Math.min(365, Number(d) || 0));
export const today = (off = 0) => new Date(Date.now() + clampDays(off) * 86400000).toISOString().slice(0, 10);

// On serverless hosts a background promise must be handed to waitUntil or it is frozen after the response.
let waitUntil = (p) => p;
try { ({ waitUntil } = await import('@vercel/functions')); } catch { /* not on Vercel */ }

// Serialise ledger read-modify-write per student.
const locks = new Map();
const withLock = (id, fn) => {
  const run = (locks.get(id) ?? Promise.resolve()).then(fn, fn);
  locks.set(id, run.catch(() => {}));
  return run;
};

const emptyLedger = (id) => ({ student: id, answered: [], misc: {}, topicsSeen: [] });
export const getLedger = async (id) => (await memory.readLedger(id)) ?? emptyLedger(id);

const pick = (en_bn, lang) => en_bn[lang] ?? en_bn.en;
const publicQuestion = (q, lang) => ({
  id: q.id, topic: q.topic, topicName: pick(TOPICS[q.topic], lang), text: pick(q.text, lang),
  options: q.options.map((o) => ({ id: o.id, text: o.text })),
});

function choose(ledger) {
  const answered = new Set(ledger.answered.map((a) => a.qid));
  const active = Object.entries(ledger.misc).filter(([, m]) => m.status === 'active')
    .sort((a, b) => a[1].lastSeen.localeCompare(b[1].lastSeen));
  for (const [id, m] of active) {
    const pool = questionsFor(id);
    const fresh = pool.filter((q) => !answered.has(q.id));
    const q = fresh[0] ?? pool.find((x) => x.id !== ledger.answered.at(-1)?.qid) ?? pool[0];
    return { q, reason: 'probe', misconceptionId: id, streak: m.streak };
  }
  const retired = new Set(Object.entries(ledger.misc).filter(([, m]) => m.status === 'mastered').map(([id]) => id));
  const eligible = QUESTIONS.filter((q) => !answered.has(q.id) &&
    !q.options.some((o) => o.misconception && retired.has(o.misconception)));
  const newTopic = eligible.find((q) => !ledger.topicsSeen.includes(q.topic));
  const q = newTopic ?? eligible[0];
  return q ? { q, reason: newTopic ? 'new-topic' : 'practice' } : { q: null, reason: 'done' };
}

export async function planNext(studentId, lang = 'en', off = 0) {
  const ledger = await getLedger(studentId);
  const plan = choose(ledger);
  if (!plan.q) return { done: true, progress: progress(ledger, lang) };
  const mis = plan.misconceptionId ? MISCONCEPTIONS[plan.misconceptionId] : null;
  const cue = mis ? mis.name.en : `${TOPICS[plan.q.topic].en}: ${plan.q.text.en}`;
  // Recall BEFORE the tutor asks or explains.
  const [briefing, syllabus] = await Promise.all([memory.recall(studentId, cue), memory.recallSyllabus(cue)]);
  const lastReason = mis && ledger.misc[plan.misconceptionId].reasonings.at(-1);
  const opening = await openingLine({
    lang, name: ROSTER[studentId], topic: pick(TOPICS[plan.q.topic], lang), reason: plan.reason,
    misconception: mis && pick(mis.name, lang), reasoning: lastReason?.text, lastDate: lastReason?.date,
    streak: plan.streak, need: MASTER_AFTER, briefing,
  });
  return {
    done: false, question: publicQuestion(plan.q, lang), opening,
    plan: { reason: plan.reason, misconceptionId: plan.misconceptionId ?? null, misconception: mis && pick(mis.name, lang), streak: plan.streak ?? 0, need: MASTER_AFTER },
    memoryUsed: { briefing, syllabus }, progress: progress(ledger, lang), today: today(off),
  };
}

function progress(ledger, lang) {
  const rows = Object.entries(ledger.misc).map(([id, m]) => ({
    id, name: pick(MISCONCEPTIONS[id].name, lang), status: m.status, streak: m.streak, wrong: m.wrong,
    firstSeen: m.firstSeen, masteredAt: m.masteredAt ?? null, reasonings: m.reasonings,
  }));
  return { misconceptions: rows, answered: ledger.answered.length };
}

export async function recordAnswer(studentId, { questionId, optionId, reasoning = '', lang = 'en', off = 0, date = today(off) }) {
  const q = questionById(questionId);
  const opt = q?.options.find((o) => o.id === optionId);
  if (!q || !opt) throw Object.assign(new Error('unknown question or option'), { status: 400 });
  const reason = String(reasoning).trim().slice(0, 500);
  const name = ROSTER[studentId] ?? studentId;
  const right = opt.correct;
  const misId = opt.misconception;
  const mis = misId && MISCONCEPTIONS[misId];

  // SAVE the attempt as the STUDENT's own words (a user message, with their name), not app-written facts.
  // The diagnosis stays out of the text: it travels as labels (metadata) and in the exact ledger.
  const said = [
    `On ${date}, in ${TOPICS[q.topic].en}, the question was: ${q.text.en}`,
    `I chose "${opt.text}" and it was marked ${right ? 'correct' : 'wrong'}.`,
    reason ? `My reasoning: "${reason}"` : 'I did not write my reasoning.',
  ].join(' ');
  const { sourceId } = await memory.remember(studentId, {
    name, content: said, title: `${TOPICS[q.topic].en} attempt, ${date}`, saidAt: `${date}T09:00:00Z`,
    labels: { kind: 'attempt', topic: q.topic, question: q.id, result: right ? 'right' : 'wrong', misconception: misId ?? 'none', lang },
  });

  let masteredNow = null;
  const ledger = await withLock(studentId, async () => {
    const l = await getLedger(studentId);
    l.answered.push({ qid: q.id, optionId, right, date });
    if (!l.topicsSeen.includes(q.topic)) l.topicsSeen.push(q.topic);
    if (misId) {
      const m = (l.misc[misId] ??= { status: 'active', wrong: 0, streak: 0, firstSeen: date, reasonings: [], sourceId, firstQuestion: q.text.en });
      if (m.status === 'mastered') { m.status = 'active'; delete m.masteredAt; m.corrected = false; m.sourceId = sourceId; m.firstQuestion = q.text.en; } // relapse
      m.wrong += 1; m.streak = 0; m.lastSeen = date;
      if (reason) m.reasonings.push({ date, text: reason });
    } else if (right) {
      for (const id of new Set(q.options.map((o) => o.misconception).filter(Boolean))) {
        const m = l.misc[id];
        if (m?.status !== 'active') continue;
        m.streak += 1; m.lastSeen = date;
        if (m.streak >= MASTER_AFTER) { m.status = 'mastered'; m.masteredAt = date; masteredNow = { id, sourceId: m.sourceId, question: m.firstQuestion, reasoning: m.reasonings.at(-1)?.text }; }
      }
    }
    await memory.writeLedger(studentId, l);
    return l;
  });

  if (masteredNow) {
    const mm = MISCONCEPTIONS[masteredNow.id];
    // CORRECT: strike the old belief in Geniffy; the earlier note stays in its history.
    const correction = `Mastered on ${date}: "${mm.name.en}" is no longer a current misconception for ${name}. ` +
      `${name} answered ${MASTER_AFTER} fresh questions on it correctly in a row.`;
    waitUntil(memory.master(studentId, { sourceId: masteredNow.sourceId, searchText: `${masteredNow.question ?? mm.name.en} ${masteredNow.reasoning ?? ''}`.trim(), correction }).then((r) =>
      withLock(studentId, async () => {
        const l = await getLedger(studentId);
        if (l.misc[masteredNow.id]) { l.misc[masteredNow.id].corrected = !!r.corrected; await memory.writeLedger(studentId, l); }
      })).catch(() => {}));
  }

  const m = misId ? MISCONCEPTIONS[misId] : null;
  return {
    right, correctOption: q.options.find((o) => o.correct).id,
    feedback: right ? null : (m ? pick(m.hint, lang) : null),
    misconception: m ? pick(m.name, lang) : null,
    mastered: masteredNow ? pick(MISCONCEPTIONS[masteredNow.id].name, lang) : null,
    progress: progress(ledger, lang),
  };
}

// ---- teacher view: most common mistakes across the batch ----------------------------------
export async function batchReport(lang = 'en', off = 0) {
  const ids = await memory.listStudentSpaces();
  const byMis = {};
  const students = [];
  for (const id of ids) {
    const l = await getLedger(id);
    const row = { id, name: ROSTER[id] ?? id, active: [], mastered: [] };
    for (const [mid, m] of Object.entries(l.misc)) {
      const e = (byMis[mid] ??= { id: mid, name: pick(MISCONCEPTIONS[mid].name, lang), topic: pick(TOPICS[MISCONCEPTIONS[mid].topic], lang), active: [], mastered: [], wrong: 0, quotes: [] });
      e.wrong += m.wrong;
      (m.status === 'active' ? e.active : e.mastered).push(row.name);
      row[m.status === 'active' ? 'active' : 'mastered'].push(pick(MISCONCEPTIONS[mid].name, lang));
      for (const r of m.reasonings.slice(-1)) e.quotes.push({ student: row.name, date: r.date, text: r.text });
    }
    students.push(row);
  }
  const common = Object.values(byMis).sort((a, b) => b.active.length - a.active.length || b.wrong - a.wrong);
  const plan = common.filter((c) => c.active.length).slice(0, 2).map((c) => ({
    misconception: c.name, students: c.active, activity: pick(MISCONCEPTIONS[c.id].classFix, lang),
  }));
  return { students, common, plan, batchSpace: memory.SHARED_SPACE, backend: memory.backend, today: today(off) };
}
