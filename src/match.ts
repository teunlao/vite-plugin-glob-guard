import { glob as tinyGlob } from 'tinyglobby'
import { getCommonBase } from './resolve'
import { slash } from './utils'

export interface MatchInput {
  globsResolved: string[]
  root: string
  importerFile: string
  exhaustive?: boolean
}

export interface MatchResult {
  cwd: string
  dot: boolean
  ignore: string[]
  matches: string[]
}

export async function matchGlobs(input: MatchInput): Promise<MatchResult> {
  const globsResolved = input.globsResolved.map(slash)
  const root = slash(input.root)
  const importerFile = slash(input.importerFile)
  const cwd = getCommonBase(globsResolved) ?? root
  const dot = !!input.exhaustive

  const ignore = dot ? [] : ['**/node_modules/**']
  const matches = (
    await tinyGlob(globsResolved, {
      cwd,
      absolute: true,
      dot,
      expandDirectories: false,
      ignore,
    })
  )
    .map(slash)
    .filter((f) => f !== importerFile)
    .sort()

  return {
    cwd,
    dot,
    ignore,
    matches,
  }
}
