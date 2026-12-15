// Offline stand-in used ONLY when no GENIFFY_API_KEY is set (development and tests).
// It mimics the small slice of the Geniffy SDK the app touches. It does not learn or
// rank anything: it is not a substitute for Geniffy, and the UI says so.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const FILE = new URL('../../.local-store.json', import.meta.url);
let db = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { spaces: {} };
const save = () => process.env.LOCAL_STORE_PERSIST === '0' ? 0 : writeFileSync(FILE, JSON.stringify(db));
const sp = (name) => (db.spaces[name] ??= { memories: [], files: {}, next: 1 });

const words = (s) => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
const score = (cue, text) => { const c = new Set(words(cue)); return words(text).filter((w) => c.has(w)).length; };
const live = (m) => !m.struck;

export const localClient = {
  name: 'local',
  async add(space, { text, title, labels, saidAt }) {
    const s = sp(space); const id = s.next++;
    s.memories.push({ id, text, title, labels: labels ?? {}, saidAt: saidAt ?? new Date().toISOString(), kind: 'note' });
    save(); return { id: String(id), memoryId: id };
  },
  async wait() {},
  async addFile(space, buffer, filename) {
    const s = sp(space); const id = s.next++;
    s.memories.push({ id, text: buffer.toString('utf8'), title: filename, labels: { kind: 'syllabus' }, saidAt: new Date().toISOString(), kind: 'file' });
    save(); return { id: String(id) };
  },
  async search(space, q, limit = 5) {
    return sp(space).memories.filter(live).map((m) => ({ m, s: score(q, m.text) })).filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.m);
  },
  async briefing(space, cue) {
    const hits = await this.search(space, cue, 6);
    return hits.map((m) => `- ${m.text.slice(0, 400)}  [${m.saidAt.slice(0, 10)}]`).join('\n');
  },
  async context(space, q) {
    const b = await this.briefing(space, q);
    return b || 'There is nothing stored about this yet. Say so rather than guessing.';
  },
  async correct(space, id, text) {
    const s = sp(space); const m = s.memories.find((x) => x.id === Number(id));
    if (!m) return { corrected: false };
    m.struck = true; m.history = true; // kept, marked, never recalled again
    s.memories.push({ id: s.next++, text, title: 'Correction', labels: { kind: 'correction' }, saidAt: new Date().toISOString(), kind: 'note', corrects: m.id });
    save(); return { corrected: true };
  },
  async filePut(space, path, text) { sp(space).files[path] = text; save(); },
  async fileGet(space, path) { return sp(space).files[path] ?? null; },
  async spaces() { return Object.keys(db.spaces); },
  async forget(space) { delete db.spaces[space]; save(); },
  async list(space) { return sp(space).memories.map((m) => ({ ...m, current: live(m) })); },
};
