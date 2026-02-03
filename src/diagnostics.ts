import type { RollupError } from 'rollup'
import { slash } from './utils'

export interface EmptyGlobFailure {
  importer: string
  importerFile: string
  loc: { line: number; column: number } | null
  globs: string[]
  globsResolved: string[]
  exhaustive: boolean
  base?: string
  cwd: string
  ignore: string[]
}

export function formatEmptyGlobFailure(f: EmptyGlobFailure): RollupError {
  const importerLabel =
    f.loc != null
      ? `${slash(f.importerFile)}:${f.loc.line}:${f.loc.column + 1}`
      : slash(f.importerFile)

  const lines: string[] = []
  lines.push('[glob-guard] Required glob matched 0 files')
  lines.push(`  importer: ${importerLabel}`)
  if (f.globs.length === 1) {
    lines.push(`  glob: ${f.globs[0]}`)
  } else {
    lines.push('  globs:')
    for (const g of f.globs) lines.push(`    - ${g}`)
  }
  lines.push('  resolved:')
  for (const g of f.globsResolved) lines.push(`    - ${g}`)
  lines.push(`  options: exhaustive=${String(f.exhaustive)}${f.base ? ` base=${f.base}` : ''}`)
  lines.push(`  cwd: ${f.cwd}`)
  if (f.ignore.length > 0) {
    lines.push('  ignore:')
    for (const i of f.ignore) lines.push(`    - ${i}`)
  }
  lines.push('  hints:')
  lines.push('    - Did you rename/move the directory?')
  lines.push('    - Did you change file extensions?')
  lines.push('    - Are you excluding everything via a negated pattern ("!...")?')

  const err = new Error(lines.join('\n')) as RollupError
  err.id = slash(f.importerFile)
  if (f.loc) err.loc = { file: err.id, line: f.loc.line, column: f.loc.column }
  return err
}

export function formatManyFailures(failures: EmptyGlobFailure[]): RollupError {
  if (failures.length === 1) return formatEmptyGlobFailure(failures[0])

  const lines: string[] = []
  lines.push(`[glob-guard] ${failures.length} required globs matched 0 files`)
  for (const f of failures) {
    const importerLabel =
      f.loc != null
        ? `${slash(f.importerFile)}:${f.loc.line}:${f.loc.column + 1}`
        : slash(f.importerFile)
    lines.push(`  - ${importerLabel}`)
    if (f.globs.length === 1) {
      lines.push(`    glob: ${f.globs[0]}`)
    } else {
      lines.push('    globs:')
      for (const g of f.globs) lines.push(`      - ${g}`)
    }
  }
  const err = new Error(lines.join('\n')) as RollupError
  return err
}
