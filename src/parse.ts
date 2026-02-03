import { parse } from '@babel/parser'
import traverse from '@babel/traverse'
import type { Comment, Node } from '@babel/types'

export interface ParsedGlobCallsite {
  importer: string
  globs: string[]
  options: {
    exhaustive?: boolean
    base?: string
  }
  loc: { line: number; column: number } | null
}

export interface ParseOptions {
  mode: 'annotated' | 'all'
}

const REQUIRED_TOKEN = 'glob-guard:required'

function hasRequiredAnnotation(comments: Comment[] | null | undefined): boolean {
  if (!comments || comments.length === 0) return false
  return comments.some((c) => c.value.includes(REQUIRED_TOKEN))
}

function isImportMetaGlobCallee(node: Node): boolean {
  if (node.type !== 'MemberExpression') return false
  if (node.computed) return false

  const object = node.object
  const property = node.property

  if (object.type !== 'MetaProperty') return false
  if (object.meta.type !== 'Identifier' || object.meta.name !== 'import') return false
  if (object.property.type !== 'Identifier' || object.property.name !== 'meta')
    return false

  return property.type === 'Identifier' && property.name === 'glob'
}

function readStringLiteral(node: Node): string | null {
  if (node.type === 'StringLiteral') return node.value
  if (node.type === 'TemplateLiteral') {
    if (node.expressions.length !== 0) return null
    return node.quasis[0]?.value?.raw ?? ''
  }
  return null
}

function readGlobsArg(node: Node): string[] | null {
  const single = readStringLiteral(node)
  if (single != null) return [single]
  if (node.type !== 'ArrayExpression') return null

  const globs: string[] = []
  for (const el of node.elements) {
    if (!el) continue
    if (el.type === 'SpreadElement') return null
    const s = readStringLiteral(el)
    if (s == null) return null
    globs.push(s)
  }
  return globs
}

function readOptions(node: Node | null | undefined): {
  exhaustive?: boolean
  base?: string
} {
  if (!node) return {}
  if (node.type !== 'ObjectExpression') return {}

  const out: { exhaustive?: boolean; base?: string } = {}
  for (const prop of node.properties) {
    if (prop.type !== 'ObjectProperty') continue
    if (prop.computed) continue
    if (prop.key.type !== 'Identifier' && prop.key.type !== 'StringLiteral') continue

    const key = prop.key.type === 'Identifier' ? prop.key.name : prop.key.value
    if (key === 'exhaustive' && prop.value.type === 'BooleanLiteral') {
      out.exhaustive = prop.value.value
    }
    if (key === 'base') {
      const base = readStringLiteral(prop.value)
      if (base != null) out.base = base
    }
  }
  return out
}

export function parseRequiredGlobCalls(
  code: string,
  importer: string,
  options: ParseOptions,
): ParsedGlobCallsite[] {
  // Fast exits.
  if (!code.includes('import.meta.glob')) return []
  if (options.mode === 'annotated' && !code.includes(REQUIRED_TOKEN)) return []

  const ast = parse(code, {
    sourceType: 'module',
    sourceFilename: importer,
    plugins: ['typescript', 'jsx'],
    errorRecovery: true,
    ranges: true,
    attachComment: true,
  })

  const results: ParsedGlobCallsite[] = []

  traverse(ast, {
    CallExpression(path) {
      if (!isImportMetaGlobCallee(path.node.callee as unknown as Node)) return

      const args = path.node.arguments
      if (args.length < 1) return
      const arg0 = args[0]
      const arg1 = args[1]

      // @babel/parser uses different node types inside CallExpression.arguments.
      // We rely on runtime checks only.
      const globNode = arg0 as unknown as Node
      const optsNode = (arg1 as unknown as Node | undefined) ?? undefined

      const globs = readGlobsArg(globNode)
      if (!globs || globs.length === 0) return

      const required =
        options.mode === 'all' ||
        (() => {
          const stmt = path.getStatementParent()?.node as any
          if (!stmt) return false
          return (
            hasRequiredAnnotation(stmt.leadingComments) ||
            hasRequiredAnnotation(stmt.trailingComments) ||
            hasRequiredAnnotation((path.node as any).leadingComments) ||
            hasRequiredAnnotation((path.node as any).trailingComments)
          )
        })()

      if (!required) return

      const opts = readOptions(optsNode)

      results.push({
        importer,
        globs,
        options: opts,
        loc: path.node.loc
          ? { line: path.node.loc.start.line, column: path.node.loc.start.column }
          : null,
      })
    },
  })

  return results
}

function getLineAndColumn(source: string, index: number): { line: number; column: number } {
  const prefix = source.slice(0, index)
  const lastNewline = prefix.lastIndexOf('\n')
  const line = prefix.split('\n').length
  const column = lastNewline === -1 ? prefix.length : prefix.length - lastNewline - 1
  return { line, column }
}

function offsetLoc(
  loc: { line: number; column: number } | null,
  startLine: number,
  startColumn: number,
): { line: number; column: number } | null {
  if (!loc) return null
  const line = startLine + loc.line - 1
  const column = loc.line === 1 ? startColumn + loc.column : loc.column
  return { line, column }
}

/**
 * Extract required glob call sites from <script> blocks inside SFC-ish files
 * (Vue/Svelte). This is a lightweight extractor: it doesn't try to fully parse
 * HTML/SFC syntax; it only slices out script contents.
 */
export function parseRequiredGlobCallsInScriptTags(
  code: string,
  importer: string,
  options: ParseOptions,
): ParsedGlobCallsite[] {
  // If the file can't possibly contain our targets, skip quickly.
  if (!code.includes('<script')) return []
  if (!code.includes('import.meta.glob')) return []
  if (options.mode === 'annotated' && !code.includes(REQUIRED_TOKEN)) return []

  const results: ParsedGlobCallsite[] = []

  let cursor = 0
  while (cursor < code.length) {
    const open = code.indexOf('<script', cursor)
    if (open === -1) break

    const openEnd = code.indexOf('>', open)
    if (openEnd === -1) break

    const close = code.indexOf('</script>', openEnd + 1)
    if (close === -1) break

    const contentStart = openEnd + 1
    const contentEnd = close
    const content = code.slice(contentStart, contentEnd)

    const start = getLineAndColumn(code, contentStart)
    const callsites = parseRequiredGlobCalls(content, importer, options)
    for (const cs of callsites) {
      results.push({
        ...cs,
        loc: offsetLoc(cs.loc, start.line, start.column),
      })
    }

    cursor = close + '</script>'.length
  }

  return results
}

/**
 * Extract required glob call sites from Astro frontmatter:
 *
 * ---
 * // TS/JS
 * ---
 */
export function parseRequiredGlobCallsInAstroFrontmatter(
  code: string,
  importer: string,
  options: ParseOptions,
): ParsedGlobCallsite[] {
  if (!code.startsWith('---')) return []
  if (!code.includes('import.meta.glob')) return []
  if (options.mode === 'annotated' && !code.includes(REQUIRED_TOKEN)) return []

  const openNewline = code.indexOf('\n')
  if (openNewline === -1) return []
  const contentStart = openNewline + 1

  const fmMatch = code.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/)
  if (!fmMatch) return []
  const frontmatter = fmMatch[1] ?? ''

  const start = getLineAndColumn(code, contentStart)
  const callsites = parseRequiredGlobCalls(frontmatter, importer, options)
  return callsites.map((cs) => ({
    ...cs,
    loc: offsetLoc(cs.loc, start.line, start.column),
  }))
}
