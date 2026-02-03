import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { describe, expect, it } from 'vitest'
import react from '@vitejs/plugin-react'
import vue from '@vitejs/plugin-vue'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import globGuard from '../src/index'
import { makeTempFixture, normalizeForSnapshot } from './utils'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const FIXTURES = path.join(__dirname, 'fixtures')

type RunBuildOptions = {
  entry?: string
  plugins?: any[]
}

async function runBuild(fixtureName: string, opts: RunBuildOptions = {}) {
  const fixtureDir = path.join(FIXTURES, fixtureName)
  const root = await makeTempFixture(fixtureDir)
  const entry = opts.entry ?? 'src/main.ts'
  try {
    await build({
      root,
      logLevel: 'silent',
      plugins: opts.plugins ?? [globGuard()],
      build: {
        outDir: 'dist',
        emptyOutDir: true,
        lib: {
          entry: path.join(root, entry),
          formats: ['es'],
          fileName: () => 'bundle.js',
        },
      },
    })
    return { ok: true as const, root }
  } catch (e: any) {
    const message = typeof e?.message === 'string' ? e.message : String(e)
    return { ok: false as const, root, message }
  }
}

function fakeAstro() {
  return {
    name: 'fake-astro',
    transform(code: string, id: string) {
      if (!id.endsWith('.astro')) return null

      const m = code.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/)
      const frontmatter = m ? m[1] : ''
      return {
        code: `${frontmatter}\nexport default {}\n`,
        map: null,
      }
    },
  }
}

describe('vite-plugin-glob-guard', () => {
  it('passes when required glob matches', async () => {
    const res = await runBuild('basic-ok')
    expect(res.ok).toBe(true)
  })

  it('fails when required glob is empty', async () => {
    const res = await runBuild('basic-empty')
    expect(res.ok).toBe(false)
    const msg = normalizeForSnapshot((res as any).message, (res as any).root)
    expect(msg).toContain('[glob-guard]')
    expect(msg).toContain('Required glob matched 0 files')
    expect(msg).toContain('glob: ./steps/*.ts')
  })

  it('fails when negated pattern excludes everything', async () => {
    const res = await runBuild('negative-patterns')
    expect(res.ok).toBe(false)
    const msg = normalizeForSnapshot((res as any).message, (res as any).root)
    expect(msg).toContain('!**/a.ts')
  })

  it('supports multiple patterns', async () => {
    const res = await runBuild('multiple-patterns')
    expect(res.ok).toBe(true)
  })

  it('respects exhaustive for node_modules', async () => {
    const off = await runBuild('exhaustive-node-modules-off')
    expect(off.ok).toBe(false)

    const on = await runBuild('exhaustive-node-modules-on')
    expect(on.ok).toBe(true)
  })

  it('respects exhaustive for dotfiles', async () => {
    const off = await runBuild('exhaustive-dotfiles-off')
    expect(off.ok).toBe(false)

    const on = await runBuild('exhaustive-dotfiles-on')
    expect(on.ok).toBe(true)
  })

  it('does nothing without annotation by default', async () => {
    const res = await runBuild('no-annotation')
    expect(res.ok).toBe(true)
  })

  it('supports block comment annotations', async () => {
    const res = await runBuild('annotation-block-ok')
    expect(res.ok).toBe(true)
  })

  it('supports type parameters on import.meta.glob', async () => {
    const res = await runBuild('type-params-ok')
    expect(res.ok).toBe(true)
  })

  it('supports template literal globs', async () => {
    const res = await runBuild('template-literal-ok')
    expect(res.ok).toBe(true)
  })

  it('supports Object.keys(import.meta.glob(...))', async () => {
    const res = await runBuild('object-keys-ok')
    expect(res.ok).toBe(true)
  })

  it('supports base option', async () => {
    const res = await runBuild('base-option-ok')
    expect(res.ok).toBe(true)
  })

  it('aggregates multiple failures across modules', async () => {
    const res = await runBuild('multiple-failures')
    expect(res.ok).toBe(false)
    const msg = normalizeForSnapshot((res as any).message, (res as any).root)
    expect(msg).toContain('2 required globs matched 0 files')
  })

  it('works with React TSX (via @vitejs/plugin-react)', async () => {
    const res = await runBuild('react-tsx-ok', {
      entry: 'src/main.tsx',
      plugins: [react(), globGuard()],
    })
    expect(res.ok).toBe(true)
  })

  it('works with Vue SFC (via @vitejs/plugin-vue) when placed before globGuard', async () => {
    const res = await runBuild('vue-sfc-empty', {
      plugins: [vue(), globGuard()],
    })
    expect(res.ok).toBe(false)
    const msg = normalizeForSnapshot((res as any).message, (res as any).root)
    expect(msg).toContain('Required glob matched 0 files')
  })

  it('passes with Vue SFC when required glob matches', async () => {
    const res = await runBuild('vue-sfc-ok', {
      plugins: [vue(), globGuard()],
    })
    expect(res.ok).toBe(true)
  })

  it('works with Svelte SFC (via @sveltejs/vite-plugin-svelte) when placed before globGuard', async () => {
    const res = await runBuild('svelte-sfc-empty', {
      plugins: [svelte(), globGuard()],
    })
    expect(res.ok).toBe(false)
    const msg = normalizeForSnapshot((res as any).message, (res as any).root)
    expect(msg).toContain('Required glob matched 0 files')
  })

  it('passes with Svelte SFC when required glob matches', async () => {
    const res = await runBuild('svelte-sfc-ok', {
      plugins: [svelte(), globGuard()],
    })
    expect(res.ok).toBe(true)
  })

  it('handles Vue SFC with multiple <script> blocks', async () => {
    const res = await runBuild('vue-two-scripts-empty', {
      plugins: [vue(), globGuard()],
    })
    expect(res.ok).toBe(false)
    const msg = normalizeForSnapshot((res as any).message, (res as any).root)
    expect(msg).toContain('Required glob matched 0 files')
    expect(msg).toMatch(/App\.vue:\d+:\d+/)
  })

  it('detects trailing annotation in Vue SFC', async () => {
    const res = await runBuild('vue-inline-annotation-empty', {
      plugins: [vue(), globGuard()],
    })
    expect(res.ok).toBe(false)
    const msg = normalizeForSnapshot((res as any).message, (res as any).root)
    expect(msg).toContain('glob: ./pages/*.ts')
  })

  it('handles Svelte <script context="module">', async () => {
    const res = await runBuild('svelte-module-script-empty', {
      plugins: [svelte(), globGuard()],
    })
    expect(res.ok).toBe(false)
    const msg = normalizeForSnapshot((res as any).message, (res as any).root)
    expect(msg).toContain('Required glob matched 0 files')
    expect(msg).toMatch(/App\.svelte:\d+:\d+/)
  })

  it('detects trailing annotation in Svelte', async () => {
    const res = await runBuild('svelte-inline-annotation-empty', {
      plugins: [svelte(), globGuard()],
    })
    expect(res.ok).toBe(false)
    const msg = normalizeForSnapshot((res as any).message, (res as any).root)
    expect(msg).toContain('glob: ./pages/*.ts')
  })

  it('handles Astro frontmatter (fake astro plugin)', async () => {
    const res = await runBuild('astro-frontmatter-empty', {
      plugins: [globGuard(), fakeAstro()],
    })
    expect(res.ok).toBe(false)
    const msg = normalizeForSnapshot((res as any).message, (res as any).root)
    expect(msg).toContain('Required glob matched 0 files')
    expect(msg).toContain('glob: ./pages/*.md')
    expect(msg).toContain('Page.astro')
  })

  it('passes with Astro frontmatter when glob matches (fake astro plugin)', async () => {
    const res = await runBuild('astro-frontmatter-ok', {
      plugins: [globGuard(), fakeAstro()],
    })
    expect(res.ok).toBe(true)
  })
})
