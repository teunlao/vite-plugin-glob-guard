import type { Plugin } from 'vite'
import {
  parseRequiredGlobCalls,
  parseRequiredGlobCallsInAstroFrontmatter,
  parseRequiredGlobCallsInScriptTags,
  type ParsedGlobCallsite,
} from './parse'
import { matchesAny, slash, stripQuery } from './utils'
import { toAbsoluteGlob } from './resolve'
import { matchGlobs } from './match'
import { formatManyFailures, type EmptyGlobFailure } from './diagnostics'
import type { GlobGuardOptions } from './types'

const DEFAULTS: Required<Pick<
  GlobGuardOptions,
  'mode' | 'failOnBuild' | 'checkOnServe' | 'failOnServe' | 'report' | 'ignoreImporters'
>> = {
  mode: 'annotated',
  failOnBuild: true,
  checkOnServe: false,
  failOnServe: false,
  report: false,
  ignoreImporters: [],
}

export default function globGuard(userOptions: GlobGuardOptions = {}): Plugin {
  const options = { ...DEFAULTS, ...userOptions }

  let root = ''
  let isBuild = false

  const callsites: ParsedGlobCallsite[] = []

  async function checkAll(this: any) {
    if (callsites.length === 0) return

    const failures: EmptyGlobFailure[] = []

    for (const cs of callsites) {
      const importerFile = stripQuery(cs.importer)

      const globsResolved = await Promise.all(
        cs.globs.map((g) =>
          toAbsoluteGlob(g, {
            root,
            importer: slash(importerFile),
            base: cs.options.base,
            resolveId: async (id, importer) => {
              const r = await this.resolve(id, importer)
              return r?.id
            },
          }),
        ),
      )

      const match = await matchGlobs({
        globsResolved,
        root,
        importerFile,
        exhaustive: cs.options.exhaustive,
      })

      if (match.matches.length === 0) {
        failures.push({
          importer: cs.importer,
          importerFile,
          loc: cs.loc,
          globs: cs.globs,
          globsResolved,
          exhaustive: !!cs.options.exhaustive,
          base: cs.options.base,
          cwd: match.cwd,
          ignore: match.ignore,
        })
      }
    }

    if (failures.length === 0) return

    // Report (optional)
    if (options.report) {
      const reportFile =
        options.report === true
          ? 'glob-guard.report.json'
          : options.report.file
      const fs = await import('node:fs/promises')
      const payload = {
        root,
        failures: failures.map((f) => ({
          importer: slash(f.importerFile),
          loc: f.loc,
          globs: f.globs,
          globsResolved: f.globsResolved,
          exhaustive: f.exhaustive,
          base: f.base,
          cwd: f.cwd,
          ignore: f.ignore,
        })),
      }
      await fs.writeFile(reportFile, JSON.stringify(payload, null, 2), 'utf8')
    }

    const err = formatManyFailures(failures)
    if (isBuild ? options.failOnBuild : options.failOnServe) {
      this.error(err)
    } else {
      this.warn(err)
    }
  }

  return {
    name: 'glob-guard',

    // We must run before Vite's internal TS/JS transforms (esbuild), otherwise
    // comment annotations may be stripped before we can read them.
    enforce: 'pre',


    configResolved(config) {
      root = slash(config.root)
      isBuild = config.command === 'build'
    },

    transform(code, id) {
      if (matchesAny(id, options.ignoreImporters)) return null

      let parsed: ParsedGlobCallsite[]
      try {
        const file = stripQuery(id)
        if (file.endsWith('.vue') || file.endsWith('.svelte')) {
          parsed = parseRequiredGlobCallsInScriptTags(code, id, { mode: options.mode })
        } else if (file.endsWith('.astro')) {
          parsed = parseRequiredGlobCallsInAstroFrontmatter(code, id, { mode: options.mode })
        } else {
          parsed = parseRequiredGlobCalls(code, id, { mode: options.mode })
        }
      } catch {
        // Some files (e.g. Vue/Svelte SFC source) are not valid JS/TS before
        // their framework plugin runs. We intentionally ignore parse failures
        // and only act on call sites we can confidently extract.
        return null
      }
      if (parsed.length > 0) callsites.push(...parsed)
      return null
    },

    async buildEnd() {
      await checkAll.call(this)
    },
  }
}
