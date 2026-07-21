# OpenAI Build Week implementation notes

TensorPaper is submitted to the **Education** track. The product goal is to make past-paper practice feel immediate: choose a paper, answer the exact question in context, receive evidence-based feedback, and verify it against the official instructions.

The submitted repository is the Electron desktop edition only; there is no hosted web version or web deployment path in this submission.

## The core idea: AI as a simulated peer marker

TensorPaper does not treat AI marking as an authoritative endpoint. It uses the selected GPT model as a simulated peer marker whose work the student is expected to audit.

The learning loop is:

1. answer a real past-paper question;
2. receive a conservative mark and an explanation tied to the supplied marking material;
3. open the official marking instructions for the exact question;
4. challenge the AI's interpretation and save a corrected mark when appropriate;
5. use the disagreement to understand the subject content and marking standard more deeply.

Self-marking is vulnerable to hindsight and attachment to one's own intended answer. Feedback between friends can also become overly generous or socially uncomfortable. TensorPaper's design hypothesis is that students can be more critical of an AI marker because it has no feelings to protect and no institutional authority. The model's fallibility is therefore part of the pedagogy: students are repeatedly reminded to inspect the real instructions and justify the final decision themselves.

The intended outcome is not obedience to a generated score. It is a learner who can explain why the official evidence supports or withholds each mark.

## Where GPT-5.6 and model choice are central

GPT-5.6 Luna is the default marking engine, not a decorative chat layer. The Electron app also lets the student choose GPT-5.4 mini or GPT-5.4 nano. For each submission TensorPaper builds a qualification-specific prompt from the selected question and its structured marking material. The prompt tells the model to award only marks supported by explicit evidence, preserve follow-through credit, and return concise student-facing feedback.

The implementation uses:

- GPT-5.6 Luna, GPT-5.4 mini, or GPT-5.4 nano;
- `none`, `low`, or `medium` reasoning with every supported model;
- either the OpenAI Responses API or an ephemeral Codex CLI run;
- strict JSON Schema output for `feedback` and `mark`;
- multimodal image input for photographed or handwritten answers;
- normalization and bounds checks after model output.

| Model        | `none`    | `low`     | `medium`  |
| ------------ | --------- | --------- | --------- |
| GPT-5.6 Luna | Supported | Supported | Supported |
| GPT-5.4 mini | Supported | Supported | Supported |
| GPT-5.4 nano | Supported | Supported | Supported |

GPT-5.6 Luna with medium reasoning is the default. For Codex CLI runs, the UI's `none` setting maps to the CLI's `minimal` effort.

Start with these files when judging the model integration:

| Area                           | Evidence                                    |
| ------------------------------ | ------------------------------------------- |
| Prompt construction            | `src/marking/v3MarkingPrompt.ts`            |
| Qualification contracts        | `src/marking/v3PromptText.ts`               |
| Electron marking orchestration | `electron/marking.ts`                       |
| OpenAI desktop provider        | `src/inference/providers/OpenAIProvider.ts` |
| Constrained Codex provider     | `electron/codexCli.ts`                      |
| Output validation              | `src/marking/markingResponse.ts`            |

## Where Codex accelerated development

Codex was used throughout planning, implementation, refactoring, and verification.

### 1. Structuring 15 papers without 45–75 hours of manual preparation

The difficult input problem was not simply reading PDFs. Each question had to be separated from the paper and connected to the correct diagrams, code, surrounding context, marks, expected response, and additional guidance in a structured format that the renderer and marker could verify.

The original manual process took roughly three to five hours per paper. Across 15 papers, that implied approximately 45–75 hours of repetitive preparation. Codex and GPT-5.6 helped build and run the extraction pipeline that produced the structured collection. Final human verification then took around **15 minutes total across all 15 papers**, not 15 minutes for each paper.

That changes the expansion economics of the project. Adding more years, qualifications, subjects, and examination boards becomes a repeatable data-engineering task instead of hundreds of hours of manual transcription.

### 2. Turning product intent into implementation contracts

Codex translated explicit acceptance criteria and a PDF rendering contract into vertical Electron slices instead of disconnected generated components. A key example is the percent-based crop contract: the data model, renderer, preview worker, and tests all use the same normalized coordinates.

### 3. Coordinating changes across runtimes

TensorPaper's desktop architecture crosses Electron's main process, its narrow preload bridge, the React renderer, local workers, and two inference providers. Codex accelerated the repetitive but error-prone work of keeping request types, prompt construction, model settings, and error handling consistent across those boundaries.

### 4. Building the local-first persistence layer

Codex helped evolve the Dexie schema and repository layer for resumable attempts, drafts, images, audio, manual verification, pinning, and safe migrations. This kept product iteration fast without introducing user accounts as a prerequisite.

### 5. Making large benchmark runs resilient

Codex and GPT-5.6 also accelerated the separate benchmark workflow. They helped build an evaluation pipeline that could:

- process large answer sets with controlled parallelism;
- respect API rate limits and retry transient failures;
- detect malformed or incomplete outputs;
- record progress and results as work completed;
- resume safely after interruption rather than restarting a run;
- surface the problems that appeared only when moving from a few examples to thousands of marks.

This made the benchmark substantially less stressful to run: it did not require constant watching or manual restarts whenever an individual request failed. The in-app benchmark presents the high-level results; the benchmark page links to the separate results repository containing the fuller evaluation artifacts.

### 6. Creating a verification loop

Codex helped turn expected behavior into tests across the stack:

- pure unit tests for routes, paper parsing, crop selection, prompts, and model response handling;
- storage integration tests with a fake IndexedDB environment;
- React component tests for question and settings behavior;
- Electron tests for marking, deep links, secure settings, and Codex CLI execution.

This was the main quality multiplier: each later change could be checked against an increasingly broad regression suite.

## Key decisions and their trade-offs

### Local-first before accounts

Attempts live in IndexedDB. Students can start immediately and their study history stays on their device. The trade-off is that cross-device sync is a roadmap item rather than part of this submission.

### Rubric-grounded marking instead of general tutoring

The model receives authoritative, question-specific marking material and must produce the lowest mark fully supported by the response. This reduces free-form helpfulness, but makes the behavior better aligned with exam practice.

### Human verification remains visible

TensorPaper links the AI result to the official marking-instruction slice and lets the learner save a corrected mark. The UI explicitly says that LLMs can make mistakes. The model assists the feedback loop; it does not replace the teacher or awarding body.

This is also the central educational decision. The AI is presented as a simulated peer marker to critique. A disagreement is not merely an error state: it prompts the student to compare both judgements with the official evidence and articulate which one is better supported.

### One prompt contract across providers

The Electron app's OpenAI API and Codex CLI providers share the V3 prompt builder and output normalizer. That limits provider-specific drift and makes test results more meaningful.

### Secrets stay outside the renderer

Saved keys are handled by Electron's main process and secure store. The renderer never receives a raw key. Environment keys are opt-in, and the Codex CLI connection reuses an authenticated CLI session without copying its credential files.

### Codex CLI runs are intentionally constrained

Each desktop marking request uses a temporary, non-persisted Codex run with a read-only sandbox, disabled tools and web search, ignored user/repository instructions, and a strict result schema. Temporary prompt, schema, image, and output files are removed after the run.

## Benchmark-driven model decisions

The in-app benchmark compares the marking prompt across 735 questions and 2,160 synthetic answers from 15 papers. It records exact-match accuracy, overmark avoidance, mark-weighted metrics, output/total tokens, latency, and estimated API cost for GPT-5.6 Luna, GPT-5.6 Terra, GPT-5.4 mini, and GPT-5.4 nano. Terra appears as a benchmark comparison; the selectable Electron marking models are Luna, mini, and nano.

This evidence informed the default of GPT-5.6 Luna and made reasoning-effort trade-offs explicit. The benchmark is intentionally presented with limitations: answers are synthetic, each setting marked each answer once, and this is project-generated evaluation rather than independent validation.

Inspect:

- `src/app/Benchmarks.tsx` for methodology and interactive presentation;
- `src/data/markingBenchmarks.ts` for the values rendered in the app;
- `public/downloads/tensorpaper-high-level-stats-2026-07-16.csv` for the downloadable summary;
- the full linked results repository from the benchmark page for raw evaluation artifacts.

## Adaptive reasoning: evaluated now, automated routing next

The submission video reaches only the start of the benchmark section, so the adaptive-reasoning work and educational data direction are documented here for judges.

Not every exam question needs the same amount of model reasoning. A direct one-mark recall question should be quick and inexpensive; a multi-step explanation, algorithm trace, or programming response may benefit from deeper reasoning.

The benchmark evaluates this as an adaptive policy that assigns `none`, `low`, or `medium` effort according to question demand. The shipped Electron app exposes all three reasoning levels for GPT-5.6 Luna, GPT-5.4 mini, and GPT-5.4 nano, and records the chosen model/effort. Automatic per-question routing and uncertainty-based escalation to human review are the next product step. They are not presented as fully deployed behavior in this submission.

That boundary matters: the benchmark provides evidence for the policy, while the current runtime remains predictable and inspectable.

## Educational data opportunity and privacy boundary

The long-term value is not limited to returning one mark. A response can be connected to the learner, class, question, course topic, and atomic marking point. With explicit consent, appropriate retention, anonymisation, minimum aggregation thresholds, and access controls, this could support:

- learner-level revision recommendations based on specific missing evidence;
- teacher views of the concepts and misconceptions affecting a class;
- school-level comparisons that identify where teaching materials or support are needed;
- carefully aggregated research across an examination board or national system.

This is a roadmap direction rather than a claim that classroom or national analytics ship today. The current submission is local-first, stores attempts on the learner's device, and does not require accounts.

## Why the problem is urgent in Scotland

The project is designed to support teachers, not replace them. That distinction is especially important as access to qualified Computing Science teaching becomes more uneven.

A 2024 Freedom of Information analysis reported that 32,616 pupils—roughly 12% of Scottish secondary pupils—attended 66 schools with no qualified Computing Science teacher ([Reform Scotland](https://www.enlighten.scot/wp-content/uploads/2024/05/Computing-the-Future-Creating-Digital-Leaders-not-Just-Consumers.pdf)). Scottish Government figures show the Computing Science workforce falling from 766 FTE in 2008/09 to 550 in 2024/25 ([2026 summary report](https://www.gov.scot/publications/computing-science-summary-report-scottish-government-computing-science-meeting-series-march-2026/pages/9/)).

Using comparable publicly funded secondary rolls, the approximate number of pupils per Computing Science teacher rose from 397 in 2008 to 574 in 2025 ([2008 roll](https://www.gov.scot/binaries/content/documents/govscot/publications/statistics/2014/12/summary-statistics-schools-scotland-5-2014-edition/documents/summary-statistics-schools-scotland-5-2014-edition-amended-february-2015/summary-statistics-schools-scotland-5-2014-edition-amended-february-2015/govscot%3Adocument/00471917.pdf), [2025 roll](https://www.gov.scot/publications/pupil-and-teacher-characteristics-2025/pages/headline-statistics/)). The national average also hides the schools with no specialist at all and teachers whose promoted or guidance roles reduce classroom availability.

TensorPaper cannot fill those posts. It can give students more opportunities to practise and receive immediate feedback, while generating better evidence about where scarce teacher attention could be most valuable.

## What is shipped and what remains a direction

| Available in this Electron submission                                 | Longer-term direction                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------ |
| Real-paper practice with synchronized question and instruction slices | More subjects, years, qualifications, and examination boards |
| Luna, mini, and nano marking with three reasoning levels              | Automatic question-aware reasoning selection                 |
| OpenAI API and constrained Codex CLI desktop connections              | Uncertainty flags and teacher review queues                  |
| Simulated peer-marking loop with official-instruction verification    | Accounts, class views, and privacy-preserving sync           |
| Local attempt history and manually corrected marks                    | Aggregated topic/marking-point educational analytics         |
| Interactive benchmark and downloadable summary data                   | Privacy-governed school and education-system insights        |

## Judge-friendly test path

1. Run `bun install --frozen-lockfile`.
2. Run `bun run electron:preview` to build and launch the desktop app.
3. In desktop settings, save an OpenAI API key or connect an authenticated Codex CLI.
4. Choose GPT-5.6 Luna, GPT-5.4 mini, or GPT-5.4 nano and select `none`, `low`, or `medium` reasoning.
5. Select **Computer Science → Higher → Full paper → 2024**.
6. Start the paper and inspect the PDF/question synchronization.
7. Submit an answer, inspect the AI feedback, then open and compare the official marking instructions.
8. Open the in-app benchmark to inspect the GPT-5.6 evaluation and methodology.

## Submission evidence map

| Build Week criterion                | Repository evidence                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Thorough Codex use                  | This document, the Electron cross-process implementation, and the test suite                                |
| Working, non-trivial implementation | Electron app, React paper runner, PDF crop pipeline, local persistence, and two desktop inference providers |
| Coherent product design             | guided selection flow, responsive paper workspace, attempts, deep links, QR codes, and verification UI      |
| Credible education impact           | real qualification workflow, official marking context, conservative feedback, and local-first access        |
| GPT-5.6 use                         | Electron Responses API/Codex providers, image support, structured outputs, and benchmark page               |

The Devpost submission must also include the public repository URL, a public demo video shorter than three minutes, and the `/feedback` Codex session ID for the session where most core functionality was built. Those submission-form values are deliberately not fabricated or stored in this repository.
