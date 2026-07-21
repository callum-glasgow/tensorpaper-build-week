# TensorPaper

<p align="center">
  <img src="build/icon.png" alt="TensorPaper app icon" width="128" height="128" />
</p>

TensorPaper is my OpenAI Build Week submission: a local-first Electron desktop study platform for Scottish Computing Science students. Students can answer real National 5, Higher, and Advanced Higher past-paper questions, submit typed or photographed answers, and receive immediate, explainable AI marking and feedback.

This repository contains the **Electron submission only**. It does not include or document a hosted web version.

The central idea is **simulated peer marking with AI**. TensorPaper does not ask students to accept an AI score as the answer. It asks them to inspect the feedback, open the actual marking instructions, challenge anything the model got wrong, and decide which marking points are genuinely supported. The AI becomes a peer marker to critique—not an examiner to obey.

Built for the **Education** track of [OpenAI Build Week](https://openai.com/build-week/).

> [!IMPORTANT]
> TensorPaper is an independent educational project. It is not affiliated with or endorsed by Qualifications Scotland/SQA or OpenAI. AI feedback is formative and can be wrong. Students should always inspect the actual marking instructions, think critically about the model's decision, and use their teacher's guidance.

## What it does

- Select a qualification, topic or full paper, and exam year.
- Render only the relevant question and marking-instruction regions from each PDF.
- Accept text or image answers and mark them against structured question-specific rubrics.
- Keep attempts, drafts, images, scores, and manual corrections local in IndexedDB.
- Share deep links and QR codes for a paper or individual question.
- Run as a macOS or Windows Electron desktop app.
- Mark through an OpenAI API key held by the Electron main process or an existing Codex CLI login.
- Choose GPT-5.6 Luna, GPT-5.4 mini, or GPT-5.4 nano with `none`, `low`, or `medium` reasoning.
- Explore an in-app benchmark covering 735 questions and 2,160 synthetic answers across 15 papers.

## The learning model: simulated peer marking

TensorPaper is deliberately designed around disagreement and verification rather than passive acceptance.

1. The student answers a real question in its original paper context.
2. The selected GPT model compares the response with question-specific marking material and explains the decisive evidence or omission.
3. The student opens the official marking-instruction slice for that exact question.
4. The student audits the AI's result, corrects it when necessary, and can save a human-verified mark.
5. Any disagreement becomes a reason to revisit the terminology, logic, algorithm, or marking point involved.

Students can find it difficult to mark their own work objectively, and peer feedback between friends can feel personal or overly generous. TensorPaper's design hypothesis is that an AI response is easier to challenge: it has no social authority and no feelings to protect. That critical distance turns marking into an active learning exercise. The useful outcome is not simply the model's score; it is the student's better understanding of why the official marking instructions do or do not award each point.

TensorPaper is therefore not intended to replace teachers or official marking. It creates more opportunities to practise, question feedback, and arrive at a better-supported judgement before a teacher's limited time is needed.

## Why this matters in Scotland

Access to Computing Science education is increasingly uneven. A 2024 Freedom of Information analysis found that **32,616 pupils—roughly 12% of Scottish secondary pupils—attended one of 66 secondary schools with no qualified Computing Science teacher** ([Reform Scotland report](https://www.enlighten.scot/wp-content/uploads/2024/05/Computing-the-Future-Creating-Digital-Leaders-not-Just-Consumers.pdf)).

Scottish Government data shows that the Computing Science teacher workforce fell from **766 FTE in 2008/09 to 550 FTE in 2024/25** ([Computing Science Summary Report, 2026](https://www.gov.scot/publications/computing-science-summary-report-scottish-government-computing-science-meeting-series-march-2026/pages/9/)). Across publicly funded secondary schools, that is approximately 397 pupils per Computing Science teacher in 2008 versus 574 in 2025, calculated from the published [2008 pupil roll](https://www.gov.scot/binaries/content/documents/govscot/publications/statistics/2014/12/summary-statistics-schools-scotland-5-2014-edition/documents/summary-statistics-schools-scotland-5-2014-edition-amended-february-2015/summary-statistics-schools-scotland-5-2014-edition-amended-february-2015/govscot%3Adocument/00471917.pdf) and [2025 pupil roll](https://www.gov.scot/publications/pupil-and-teacher-characteristics-2025/pages/headline-statistics/).

TensorPaper cannot solve the teacher shortage, and it should never be presented as a substitute for a qualified teacher. Its role is to give students more feedback opportunities while helping teachers see where their time and support could have the greatest impact.

## Quick start

### Prerequisites

- [Bun](https://bun.sh/) 1.3 or later
- macOS or Windows
- One marking connection:
  - an OpenAI API key; or
  - [Codex CLI](https://developers.openai.com/codex/cli/) authenticated with `codex login`

### 1. Install dependencies

From a fresh clone of this repository:

```bash
bun install --frozen-lockfile
```

### 2. Build and launch the Electron app

```bash
bun run electron:preview
```

This builds the renderer and Electron main process, then opens TensorPaper as a desktop application. Paper selection, PDF viewing, attempt history, and the benchmark page work before a marking connection is configured.

### 3. Choose a marking connection

Open **Settings** inside TensorPaper and choose either:

- **OpenAI API:** save a key through the desktop settings. The key is handled by Electron's main process and secure store; it is never passed to the renderer.
- **Codex CLI:** select **Connect Codex CLI** to reuse an existing `codex login`. TensorPaper checks the CLI connection without reading or copying Codex credential files.

You can also make an environment key available to Electron, but the app will not use it unless you explicitly allow that source in settings:

```bash
export OPENAI_API_KEY="your-openai-api-key"
bun run electron:preview
```

Never put a key in source code, the renderer, or a committed file.

### Model and reasoning choices

Every supported model can be paired with every supported reasoning level:

| Model        | `none` | `low` | `medium` |
| ------------ | ------ | ----- | -------- |
| GPT-5.6 Luna | Yes    | Yes   | Yes      |
| GPT-5.4 mini | Yes    | Yes   | Yes      |
| GPT-5.4 nano | Yes    | Yes   | Yes      |

GPT-5.6 Luna with medium reasoning is the default. When the Codex CLI connection is selected, TensorPaper maps the UI's `none` setting to Codex's `minimal` reasoning level.

### Build an installable desktop package

Run this on the target operating system:

```bash
bun run electron:dist
```

Electron Builder writes packaged artifacts to `release/`. The repository config includes macOS ZIP and Windows NSIS/portable targets.

## Sample data

No download or import is required. The repository includes:

- 15 Computer Science paper datasets across National 5, Higher, and Advanced Higher;
- 2022–2025 and specimen question/marking PDFs under `public/papers/`;
- structured question, crop, mark, and rubric data under `public/CS_JSON/`;
- a high-level GPT model benchmark CSV under `public/downloads/`.

A fast judge flow is: **Computer Science → Higher → Full paper → 2024 → Start paper**. Enter an answer and select **Submit answer** after configuring the OpenAI API or Codex CLI connection. Automated tests use mocked inference and do not require an API key.

The SQA materials are not covered by the MIT license. See [Third-party notices](THIRD_PARTY_NOTICES.md) before redistributing or using the project commercially.

## Test and build

```bash
bun run lint
bun test
bun run build
```

`bun test` includes Electron tests for marking, deep links, secure key selection, desktop settings, and the constrained Codex CLI command.

## How the GPT models are used

In API mode, TensorPaper sends the selected question, its official rubric-derived marking material, and the student's answer to the OpenAI Responses API. In Codex mode, it sends the same prompt contract through an ephemeral Codex CLI run. The student can choose GPT-5.6 Luna, GPT-5.4 mini, or GPT-5.4 nano, each with `none`, `low`, or `medium` reasoning.

The marker is constrained by three design choices:

1. Qualification-specific system prompts require conservative, evidence-based marking.
2. Strict JSON Schema output limits the response to a numeric mark and concise feedback.
3. TensorPaper validates and bounds the structured result before presenting or storing it.

The same prompt contract is used for text and image answers and by both desktop providers. The relevant implementation starts in:

- `src/marking/v3MarkingPrompt.ts` and `src/marking/v3PromptText.ts`
- `electron/marking.ts`
- `electron/codexCli.ts`
- `src/inference/providers/OpenAIProvider.ts`
- `src/marking/markingResponse.ts`

The benchmark page makes the quality/cost trade-off visible rather than treating model choice as a guess. It compares GPT-5.6 Luna and Terra with smaller GPT-5.4 models over the same synthetic-answer set. Terra is included for benchmark comparison only; the selectable Electron models are GPT-5.6 Luna, GPT-5.4 mini, and GPT-5.4 nano. These are project benchmarks, not an independent certification; the methodology and limitations are documented in the app and the summary CSV is included in this repository.

## How Codex accelerated the workflow

Codex was the implementation partner across the project, not just a code-completion tool. It accelerated the work in six places:

- **Paper preparation:** manually separating a paper and connecting every question to its diagrams, code, context, marking points, and additional guidance took roughly three to five hours. Codex and GPT-5.6 helped build and run a structured extraction pipeline for all 15 papers—a manual baseline of approximately 45–75 hours. Final human verification took around **15 minutes total for the complete 15-paper collection**, not 15 minutes per paper.
- **Plan to working slices:** Codex turned the product goals into vertical Electron slices spanning the renderer, PDF processing, local storage, desktop settings, and inference providers.
- **Cross-layer implementation:** Codex helped keep shared types and marking behavior aligned between Electron's main process, preload bridge, renderer, local workers, and test suites.
- **Prompt and reliability iteration:** the marking prompt was evolved into a qualification-specific V3 contract with atomic marking items, dependency notes, strict structured output, and response validation.
- **Benchmark orchestration:** Codex and GPT-5.6 helped create an evaluation pipeline that processes large answer sets with bounded parallelism, API rate-limit handling, retries, malformed-output detection, progress recording, and safe continuation after interruptions. That removed the need to constantly supervise and restart long runs when scale-only failures appeared. The fuller artifacts are in the linked [benchmark results repository](https://github.com/callum-glasgow/openai-sqa-marking-results).
- **Verification:** Codex generated and refined unit, integration, component, and Electron coverage so changes could be checked against behavior rather than visual inspection alone.

The desktop app also exposes Codex as a product capability: a judge can connect a signed-in Codex CLI and mark locally without pasting an API key into the renderer. Each marking request uses an ephemeral run, a read-only sandbox, disabled tools/web search, a strict output schema, and temporary files that are removed afterward.

For a file-by-file account of the major decisions and Codex/GPT-5.6 touchpoints, see [Build Week implementation notes](docs/BUILD_WEEK.md).

## Adaptive reasoning and the longer-term data opportunity

> [!NOTE]
> The submission video reaches only the beginning of the benchmark section. This section records two important parts that did not fit in the video: the adaptive-reasoning work and the longer-term educational data opportunity.

The benchmark also explores a question-aware reasoning policy: short, direct questions can use less reasoning, while explanations, algorithms, and programming questions can receive more. This is measured as an **adaptive** strategy in the benchmark page. The Electron app currently lets the student choose `none`, `low`, or `medium` reasoning for GPT-5.6 Luna, GPT-5.4 mini, and GPT-5.4 nano; automatic per-question routing and uncertainty-based human-review flags are a next step, not claimed here as a fully shipped feature.

The longer-term opportunity goes beyond automatic marking. With appropriate consent, privacy boundaries, anonymisation, and minimum group sizes, each response could be connected to a learner, class, question, course topic, and individual marking point. That could help:

- a student identify exactly what to revise next;
- a teacher see which concepts a class is struggling with and why;
- a school compare patterns across classes and target learning support;
- education organisations study aggregated patterns without exposing individual learners.

The goal is to turn each past-paper answer into useful feedback for one student and, over time, carefully governed evidence for improving education more broadly.

## Key technical decisions

| Decision                     | Why it matters                                                                                 | Where to inspect                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Local-first attempt storage  | Students can resume work without an account; personal attempt data stays on-device by default. | `src/storage/`                                           |
| Main-process secret boundary | API keys remain in Electron's main process and secure store; the renderer never receives them. | `electron/main.ts`, `src/main/settings/`                 |
| Shared prompt contract       | OpenAI API and Codex CLI marking apply the same qualification-specific rules.                  | `src/marking/`, `electron/marking.ts`                    |
| Percent-based PDF crops      | Question slices stay aligned at different viewport sizes and render scales.                    | `src/rendering/`, `src/pdf/`                             |
| Human verification path      | Students can compare with official instructions and save a corrected mark.                     | `src/components/QuestionPane.tsx`, `src/storage/repo.ts` |
| Constrained Codex execution  | Each CLI mark is ephemeral, schema-bound, read-only, tool-disabled, and cleaned up after use.  | `electron/codexCli.ts`                                   |

## Architecture

```text
Electron desktop app
├── Main process: windows, secure settings, deep links, inference providers
├── Preload bridge: narrow typed IPC boundary
└── React renderer
    ├── PDF.js question/mark-scheme slicing
    ├── IndexedDB/Dexie local attempt storage
    └── OpenAI API or ephemeral Codex CLI marking through the main process
```

Tech stack: TypeScript, Electron, React 19, Vite, Tailwind CSS, shadcn/ui primitives, PDF.js, Dexie, and Bun.

## Configuration reference

| Variable         | Required | Purpose                                                                                      |
| ---------------- | -------- | -------------------------------------------------------------------------------------------- |
| `OPENAI_API_KEY` | No       | Optional environment key; Electron uses it only after the user grants permission in settings |

## Repository layout

```text
electron/       Electron main process, secure settings, and Codex CLI provider
public/         Paper assets, structured sample data, and benchmark CSV
scripts/        Development and analysis scripts
src/            Desktop renderer, marking, inference, PDF rendering, and local storage
tests/          Unit, integration, component, and Electron tests
```

## Privacy and limitations

- Desktop attempts are stored locally in the app's persistent IndexedDB partition.
- OpenAI API mode sends the selected question/rubric and submitted answer to OpenAI.
- Codex CLI mode uses the user's existing authenticated Codex connection through a temporary, constrained run.
- API keys stay in Electron's main process and are not exposed to the renderer.
- AI marking is formative guidance, not an official grade.
- Current subject coverage is Scottish Computing Science only.
- The Electron app supports typed answers, photographed/image answers, and operating-system dictation.

## License

Project-authored source code and documentation are available under the [MIT License](LICENSE). SQA papers, marking instructions, and derived structured content remain subject to their owners' terms and are expressly excluded; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
