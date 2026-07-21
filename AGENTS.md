# TensorPaper dev rules

1. Use Bun for everything: `bun` / `bunx`. Never use npm/yarn/pnpm.
2. TypeScript only.
3. UI: Tailwind + shadcn/ui in `src/components/ui`.
4. Icons: `lucide-react`.
5. Never expose API keys to the renderer; route inference through the typed Electron preload bridge.
6. Do not modify or commit `.dev.vars` / `.env` files.
