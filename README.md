<p align="center">
  <img src="https://www.buildathon.studio1hq.com/brand-kit/readme-banner.jpg" alt="Buildathon 2026 by Studio1" width="100%" />
</p>

<h1 align="center">Bhul-Shudhi (ভুল-শুদ্ধি)</h1>

<p align="center">Team <b>404 Not Found</b></p>

<p align="center">A maths tutor for Madhyamik students that remembers <em>why</em> each answer was wrong, plans the next lesson around it, and retires the mistake once it is mastered.</p>

<p align="center">
  <img src="https://img.shields.io/badge/Buildathon-2026-2f8cff?style=flat-square" alt="Buildathon 2026" />
  <img src="https://img.shields.io/badge/Problem%20statement-PS--03-f26a1b?style=flat-square" alt="Problem statement" />
  <img src="https://img.shields.io/badge/Memory-Geniffy-17b26a?style=flat-square" alt="Built with Geniffy" />
</p>

<p align="center">
  <a href="#demo">Demo</a> ·
  <a href="#the-problem">Problem</a> ·
  <a href="#how-geniffy-is-used">Geniffy</a> ·
  <a href="#run-it-locally">Run it</a> ·
  <a href="#team">Team</a>
</p>

---

## Demo

| | |
| --- | --- |
| Video (3 minutes) | _add link after recording_ |
| Live app | _add the Vercel URL after deploying_ (or run locally: `npm start`) |
| Slides (PDF) | [docs/slides.pdf](docs/slides.pdf) (editable: [docs/deck/](docs/deck/bhul-shudhi-slides.pptx)) |
| Problem statement | PS-03 · Adaptive Tutoring from Past Mistakes ([all statements](https://www.buildathon.studio1hq.com/problem-statements)) |

| Day 1: wrong answer saved | Days later: tutor aims at it | Teacher: batch view |
| --- | --- | --- |
| ![](docs/screens/2-wrong-answer-saved.png) | ![](docs/screens/crop-probe.png) | ![](docs/screens/crop-teacher.png) |

## The problem

Students preparing for Madhyamik, HS and WBJEE repeat the same mistakes for months. Mock tests track marks, not misunderstanding; every new AI chat starts from zero; and a teacher with a batch of 60 cannot follow each student's gaps.

## What we built

- **Student:** answers a question and writes *why*, in English or বাংলা. A wrong answer is saved with that reasoning and the date. Days later the tutor opens with a question aimed at that exact mistake, quoting the student's own words. After two right answers in a row the mistake is marked mastered and stops coming up.
- **Teacher:** the most common mistakes across the batch with students' own words, and a plan for tomorrow's class. The syllabus is added once to a shared batch space.
- **Memory controls:** "What do you remember?" and "Forget me" for every student.

Every wrong option in the question bank ([src/server/content.js](src/server/content.js)) is mapped to the misconception it reveals, so the diagnosis is the question author's, never a model's guess.

## How Geniffy is used

| Step | What happens | Code |
| --- | --- | --- |
| Save | Each attempt is saved as a **user message in the student's own words** (the question, what they chose, their verbatim reasoning) with the date. The diagnosis is only metadata (labels), and nothing a model wrote is saved. | [`remember`](src/memory/index.js), called from [`recordAnswer`](src/server/tutor.js) |
| Return | A later session (the demo clock skips days) opens with no re-explaining. | [`planNext`](src/server/tutor.js) |
| Retrieve | `briefing(cue)` runs **before** the tutor asks or explains. The batch syllabus is read from the shared space the same way. | [`recall`, `recallSyllabus`](src/memory/index.js) |
| Continue | The next question targets the remembered mistake; the opening quotes the student's earlier words. | [`planNext`](src/server/tutor.js), [`openingLine`](src/server/llm.js) |
| Correct | On mastery, `memories.correct()` strikes the old belief. The earlier note stays in Geniffy's history. | [`master`](src/memory/index.js) |
| Shared notes | `memories.addFile()` puts the syllabus in the batch space once. | [`addSyllabus`](src/memory/index.js) |
| Visible + forget | `context()` for "What do you remember?", `forgetSpace()` for "Forget me". | [`whatDoYouRemember`, `forget`](src/memory/index.js) |

- **Spaces:** one per student (`student_<id>`, id from our own sign-in, never from the request) plus one shared batch space `batch_class10_a`.
- **Data:** synthetic test students only; "Forget me" supported.
- **Mastery counters** (right-in-a-row streaks) are kept as an exact file in a separate Geniffy space `state_<id>`, not in the student's own space: in live testing a ledger file inside the student's space was learned as facts ("streak is 0") and went stale in briefings. The app itself is stateless (signed-cookie sessions), so it runs on serverless hosts.
- **Key:** `GENIFFY_API_KEY` is read on the server only. [`src/memory/index.js`](src/memory/index.js) is the only file that imports Geniffy.

### Built with Geniffy (coding agent over MCP)

The rule book also asks that the team's coding agent was connected to Geniffy over MCP while building.
Proof: _add screenshot to `docs/geniffy-mcp-proof.png` and mention the agent used here._

## Impact

A mastered mistake costs the student two right answers to retire; a repeated mistake is caught by the next session instead of the next exam. In our test run a mastered mistake produced zero further questions on it, and the teacher view turns five students' answers into a ranked list of what to teach tomorrow.

## How it works

![Architecture](docs/architecture.png)

The browser talks only to our Express routes. The server plans the next question from remembered mistakes, and every memory call goes through [`src/memory/index.js`](src/memory/index.js) to Geniffy. An optional Claude call phrases the opening line, with the briefing inside `<memory>` tags as notes, not instructions.

## Project structure

```
.
├── README.md
├── .env.example            # GENIFFY_API_KEY (and optional keys), no values
├── .gitignore              # includes .env and .state/
├── api/index.js            # Vercel entry
├── vercel.json
├── data/syllabus.md        # shared batch notes, added once with add_file
├── docs/
│   ├── slides.pdf          # Buildathon presentation template, filled in
│   ├── deck/               # editable .pptx
│   ├── architecture.png
│   └── screens/            # live screenshots
├── scripts/seed.js         # synthetic test students
├── test/                   # demo-flow test + live Geniffy round trip
└── src/
    ├── memory/             # the only code that talks to Geniffy
    ├── app/                # UI (plain HTML/JS)
    └── server/             # API routes, tutor planning, model call
```

## Run it locally

```bash
git clone https://github.com/debojit-dev0/bhul-shudhi.git
cd bhul-shudhi
cp .env.example .env     # add GENIFFY_API_KEY (https://geniffy.com/app/keys)
npm install
npm run seed             # synthetic students + syllabus
npm start                # http://localhost:3000
npm test                 # demo flow; the live Geniffy round trip runs when a key is set
```

**Demo script:** sign in as Asha → answer `1/3 + 1/4` with `2/7`, write "I added the tops and the bottoms" → click **+3 days** → the tutor quotes her words with a fractions question → answer two right → "Mastered" → **What do you remember?** → sign out → **Teacher view**.

### Deploy on Vercel

Import the repo at https://vercel.com/new. [`api/index.js`](api/index.js) and [`vercel.json`](vercel.json) run the Express app as one function. In the project's Environment Variables set `GENIFFY_API_KEY` (server only), and optionally `SESSION_SECRET` and `ANTHROPIC_API_KEY`.

Never commit `.env`. Without a key the app runs on an offline stand-in store (flagged in the header); it does not learn or rank anything and is not Geniffy.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Plain HTML, CSS, JavaScript |
| Backend | Node 20+, Express |
| AI model | Claude (optional, opening line only) |
| Memory | Geniffy |

## Team

| Name | Role | GitHub |
| --- | --- | --- |
| Debojit Guchhait (team leader) | | [@debojit-dev0](https://github.com/debojit-dev0) |

## Submission checklist

- [x] The demo shows save, return, retrieve and continue
- [x] Geniffy is used in the core flow, with links to the files above
- [ ] The 3-minute video is linked (slides PDF is in `docs/`)
- [x] `.env.example` is included and no keys are committed
- [ ] MCP-connected coding agent proof added
- [ ] The developer feedback form is submitted: https://forms.gle/mLqomeCAViCzQPEN7

---

<p align="center">Built at <a href="https://www.buildathon.studio1hq.com">Buildathon 2026</a> by Studio1 · Memory by <a href="https://geniffy.com">Geniffy</a></p>
