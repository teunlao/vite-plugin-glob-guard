# vite-plugin-glob-guard (Agent Notes)

An opt-in guardrail for `import.meta.glob(...)` that fails the build when a glob
declared as required matches zero files.

The goal of this file is to keep the project narrowly scoped and predictable.
It should not drift into a generic "Vite linter".

## Why this exists

Vite expands `import.meta.glob()` at build time. When a glob matches zero files,
Vite usually does not error, which is correct for optional content.

But for many teams, some globs are required (posts, locales, icons, registries).
When those silently become empty, bugs show up late (QA/prod) and are often subtle.

This plugin introduces an explicit contract:

"This glob must match at least one file." -> enforced in CI/build.

## Non-goals

- Do not change Vite's glob expansion behavior.
- Do not invent a new glob API.
- Do not enforce anything unless the user opts in.

## How users opt in

Default mode is annotation-based. A call site is required when it has a nearby
comment containing `glob-guard:required`.

Examples:

```ts
// glob-guard:required
const posts = import.meta.glob('./posts/*.md', { eager: true })
```

```ts
/* glob-guard:required */
const icons = import.meta.glob('./icons/*.svg', { query: '?raw', import: 'default' })
```

## Contract (what gets checked)

For each required call site:

1) Parse `import.meta.glob(globOrArray, options?)`.
2) Resolve the glob(s) with Vite-compatible semantics (`base`, `/`, `./`, `../`, `!`).
3) Match on disk using `tinyglobby` (same as Vite 7).
4) If match count is 0 -> fail the build (or warn in serve if configured).

Options that affect matching (supported):

- `exhaustive`: enables dotfiles + includes `node_modules`
- `base`: changes resolution base

Notes:

- Patterns can be an array.
- Negated patterns start with `!`.
- By default, `**/node_modules/**` is ignored unless `exhaustive: true`.

## Implementation notes (current)

- Hooks: `transform()` collects required call sites; `buildEnd()` runs checks once.
- Parsing:
  - JS/TS/JSX: Babel parser.
  - Vue/Svelte: extract `<script>...</script>` content and parse that.
  - Astro: extract frontmatter (`--- ... ---`) and parse that.
- Glob resolution: `src/resolve.ts` mirrors Vite's `toAbsoluteGlob` logic (MIT attribution).
- Matching: `tinyglobby.glob(..., { dot, ignore })` with deterministic sorting.

## Public options

```ts
export interface GlobGuardOptions {
  mode?: 'annotated' | 'all'
  failOnBuild?: boolean
  checkOnServe?: boolean
  failOnServe?: boolean
  report?: false | true | { file: string }
  ignoreImporters?: (string | RegExp)[]
}
```

## Diagnostics expectations

When failing the build, errors must be actionable:

- importer path + line/column
- original glob(s)
- resolved absolute glob(s)
- computed ignore rules
- a few common hints
