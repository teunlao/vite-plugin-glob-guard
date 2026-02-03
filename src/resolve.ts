// Portions of this file are based on Vite's importMetaGlob implementation:
// https://github.com/vitejs/vite/blob/v7.3.1/packages/vite/src/node/plugins/importMetaGlob.ts
// Vite is licensed under the MIT License.

import { isAbsolute, posix } from 'node:path'
import picomatch from 'picomatch'
import { escapePath } from 'tinyglobby'
import { slash } from './utils'

export interface ResolveContext {
  root: string
  importer: string
  base?: string
  resolveId: (id: string, importer?: string) => Promise<string | undefined>
}

function globSafePath(p: string): string {
  // slash path to ensure \ is converted to / as \ could lead to a double escape scenario
  return escapePath(slash(p))
}

function lastNthChar(str: string, n: number) {
  return str.charAt(str.length - 1 - n)
}

function globSafeResolvedPath(resolved: string, glob: string) {
  let numEqual = 0
  const maxEqual = Math.min(resolved.length, glob.length)
  while (numEqual < maxEqual && lastNthChar(resolved, numEqual) === lastNthChar(glob, numEqual)) {
    numEqual += 1
  }
  const staticPartEnd = resolved.length - numEqual
  const staticPart = resolved.slice(0, staticPartEnd)
  const dynamicPart = resolved.slice(staticPartEnd)
  return globSafePath(staticPart) + dynamicPart
}

export async function toAbsoluteGlob(glob: string, ctx: ResolveContext): Promise<string> {
  let pre = ''
  if (glob[0] === '!') {
    pre = '!'
    glob = glob.slice(1)
  }

  const root = globSafePath(ctx.root)

  let dir: string
  if (ctx.base) {
    if (ctx.base[0] === '/') {
      dir = posix.join(root, ctx.base)
    } else {
      dir = posix.resolve(globSafePath(posix.dirname(ctx.importer)), ctx.base)
    }
  } else {
    dir = globSafePath(posix.dirname(ctx.importer))
  }

  if (glob[0] === '/') return pre + posix.join(root, glob.slice(1))
  if (glob.startsWith('./')) return pre + posix.join(dir, glob.slice(2))
  if (glob.startsWith('../')) return pre + posix.join(dir, glob)
  if (glob.startsWith('**')) return pre + glob

  const resolved = slash((await ctx.resolveId(glob, ctx.importer)) || glob)
  if (isAbsolute(resolved)) {
    return pre + globSafeResolvedPath(resolved, glob)
  }

  throw new Error(
    `Invalid glob: "${glob}" (resolved: "${resolved}"). It must start with '/' or './'`,
  )
}

export function getCommonBase(globsResolved: string[]): null | string {
  const bases = globsResolved
    .filter((g) => g[0] !== '!')
    .map((glob) => {
      let { base } = picomatch.scan(glob)
      if (posix.basename(base).includes('.')) base = posix.dirname(base)
      return base
    })

  if (!bases.length) return null

  let commonAncestor = ''
  const parts = bases[0].split('/')
  for (let i = 0; i < parts.length; i++) {
    const candidate = parts.slice(0, i + 1).join('/')
    if (bases.every((b) => b.startsWith(candidate))) commonAncestor = candidate
    else break
  }
  if (!commonAncestor) commonAncestor = '/'
  return commonAncestor
}
