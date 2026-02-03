# vite-plugin-glob-guard

Opt-in guardrails for `import.meta.glob(...)`.

## What it is

When a glob pattern stops matching (rename/move, wrong extension, negation patterns, etc.),
Vite typically does not fail the build; you can end up with an empty object `{}`.

This plugin is meant to make that failure mode opt-in and explicit: mark a glob call site
as required and fail the build if it matches zero files.

This plugin lets you mark some glob imports as required and fail the build when
they match zero files.

## Install

```bash
npm i -D vite-plugin-glob-guard
```

## Usage

Vite config:

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import globGuard from 'vite-plugin-glob-guard'

export default defineConfig({
  plugins: [globGuard()],
})
```

Mark required call sites:

```ts
// glob-guard:required
const posts = import.meta.glob('./posts/*.md', { eager: true })
```

CommonJS config (if you use `vite.config.cjs`):

```js
const globGuard = require('vite-plugin-glob-guard')

module.exports = {
  plugins: [globGuard()],
}
```

## Options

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

Defaults:

- `mode: 'annotated'`
- `failOnBuild: true`
- `checkOnServe: false`
- `failOnServe: false`
- `report: false`

## Example error

```
[glob-guard] Required glob matched 0 files
  importer: src/content.ts:12:5
  glob: ./posts/*.md
  resolved:
    - /abs/path/to/project/src/posts/*.md
  hints:
    - Did you rename/move the directory?
    - Did you change file extensions?
    - Are you excluding everything via a negated pattern ("!...")?
```

## Notes

- Vite 7+ only.
- Vue/Svelte: the plugin inspects `<script>` blocks (including `<script setup>` and
  Svelte `context="module"`).
- Astro: the plugin inspects frontmatter (`--- ... ---`).

## Design notes

See `AGENTS.md` for the detailed spec, non-goals, and implementation plan.
