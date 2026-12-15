import express from 'express';
import { randomBytes, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as memory from '../memory/index.js';
import { ROSTER, planNext, recordAnswer, batchReport, getLedger, clampDays, today } from './tutor.js';

const app = express();
app.use(express.json({ limit: '50kb' }));
app.use(express.static(new URL('../app/', import.meta.url).pathname));

// Our own sign-in (demo roster, test data only). Stateless: the session is an HMAC-signed cookie, so it
// works on serverless hosts. The student id lives in the signed cookie, never in a request body.
const SECRET = process.env.SESSION_SECRET || createHash('sha256').update(`session:${process.env.GENIFFY_API_KEY || randomBytes(16).toString('hex')}`).digest('hex');
const sign = (v) => createHmac('sha256', SECRET).update(v).digest('base64url');
const seal = (obj) => { const v = Buffer.from(JSON.stringify(obj)).toString('base64url'); return `${v}.${sign(v)}`; };
const unseal = (tok) => {
  const [v, mac] = String(tok ?? '').split('.');
  if (!v || !mac || mac.length !== sign(v).length || !timingSafeEqual(Buffer.from(mac), Buffer.from(sign(v)))) return null;
  try { const o = JSON.parse(Buffer.from(v, 'base64url').toString()); return o.exp > Date.now() ? o : null; } catch { return null; }
};
const cookie = (req, n) => req.headers.cookie?.split(/;\s*/).map((c) => c.split('=')).find(([k]) => k === n)?.[1];
const secure = process.env.VERCEL ? '; Secure' : '';
const sessionOf = (req) => unseal(cookie(req, 'sid'));
const dayOf = (req) => clampDays(cookie(req, 'days'));
const auth = (role) => (req, res, next) => {
  const s = sessionOf(req);
  if (!s || s.role !== role) return res.status(401).json({ error: 'sign in first' });
  req.user = s; next();
};
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error(e.message, e.requestId ? `(request id ${e.requestId})` : '');
  res.status(e.status ?? 500).json({ error: e.status ? e.message : 'something went wrong; try again' });
});
const lang = (req) => (req.query.lang === 'bn' || req.body?.lang === 'bn' ? 'bn' : 'en');

app.get('/api/config', (_req, res) => res.json({ roster: ROSTER, backend: memory.backend, today: today(dayOf(req)), dayOffset: dayOf(req) }));

app.post('/api/login', (req, res) => {
  const { role, student } = req.body ?? {};
  if (role === 'student' && !ROSTER[student]) return res.status(400).json({ error: 'unknown student' });
  if (role !== 'student' && role !== 'teacher') return res.status(400).json({ error: 'bad role' });
  res.setHeader('Set-Cookie', `sid=${seal({ role, student: role === 'student' ? student : null, exp: Date.now() + 8 * 3600e3 })}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800${secure}`);
  res.json({ role, student: role === 'student' ? student : null, name: ROSTER[student] ?? 'Teacher' });
});
app.post('/api/logout', (_req, res) => { res.setHeader('Set-Cookie', `sid=; Max-Age=0; Path=/${secure}`); res.json({ ok: true }); });
app.get('/api/me', (req, res) => { const s = sessionOf(req); res.json(s ? { role: s.role, student: s.student, name: ROSTER[s.student] ?? 'Teacher' } : {}); });

// demo clock: "a few days later"
app.post('/api/clock', (req, res) => { const d = clampDays(req.body?.days); res.setHeader('Set-Cookie', `days=${d}; Path=/; SameSite=Lax; Max-Age=86400${secure}`); res.json({ today: today(d), dayOffset: d }); });

// ---- student ----
app.get('/api/next', auth('student'), wrap(async (req, res) => res.json(await planNext(req.user.student, lang(req), dayOf(req)))));
app.post('/api/answer', auth('student'), wrap(async (req, res) =>
  res.json(await recordAnswer(req.user.student, { ...req.body, lang: lang(req), off: dayOf(req), date: undefined }))));
app.get('/api/progress', auth('student'), wrap(async (req, res) => res.json(await getLedger(req.user.student))));
app.get('/api/memory', auth('student'), wrap(async (req, res) => res.json({
  space: memory.spaceFor(req.user.student), backend: memory.backend,
  context: await memory.whatDoYouRemember(req.user.student), ledger: await getLedger(req.user.student),
})));
app.delete('/api/memory', auth('student'), wrap(async (req, res) => { await memory.forget(req.user.student); res.json({ forgotten: true }); }));

// ---- teacher ----
app.get('/api/teacher', auth('teacher'), wrap(async (req, res) => res.json(await batchReport(lang(req), dayOf(req)))));
app.post('/api/teacher/syllabus', auth('teacher'), express.raw({ type: '*/*', limit: '10mb' }), wrap(async (req, res) => {
  const upload = Buffer.isBuffer(req.body) && req.body.length;
  const filename = upload ? String(req.query.filename || 'syllabus.md').replace(/[^\w.-]/g, '_') : 'syllabus.md';
  const buf = upload ? req.body : await readFile(new URL('../../data/syllabus.md', import.meta.url));
  await memory.addSyllabus(buf, filename);
  res.json({ added: filename, space: memory.SHARED_SPACE });
}));

const port = process.env.PORT || 3000;
if (process.argv[1].endsWith('server.js')) app.listen(port, () => console.log(`Bhul-Shudhi tutor on http://localhost:${port}  (memory: ${memory.backend})`));
export default app;
