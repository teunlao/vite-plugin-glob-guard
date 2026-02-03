export function slash(p: string): string {
  return p.replace(/\\/g, '/')
}

export function stripQuery(id: string): string {
  const i = id.indexOf('?')
  return i === -1 ? id : id.slice(0, i)
}

export function toArray<T>(value: T | T[]): T[] {
  return Array.isArray(value) ? value : [value]
}

export function matchesAny(
  value: string,
  patterns: (string | RegExp)[] | undefined,
): boolean {
  if (!patterns || patterns.length === 0) return false
  return patterns.some((p) => (typeof p === 'string' ? p === value : p.test(value)))
}
