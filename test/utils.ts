import path from 'node:path'
import fs from 'node:fs/promises'

export async function copyDir(src: string, dst: string): Promise<void> {
  await fs.mkdir(dst, { recursive: true })
  const entries = await fs.readdir(src, { withFileTypes: true })
  for (const e of entries) {
    const from = path.join(src, e.name)
    const to = path.join(dst, e.name)
    if (e.isDirectory()) await copyDir(from, to)
    else if (e.isSymbolicLink()) {
      const link = await fs.readlink(from)
      await fs.symlink(link, to)
    } else {
      await fs.copyFile(from, to)
    }
  }
}

export async function makeTempFixture(fixtureDir: string): Promise<string> {
  const tmpRoot = path.join(process.cwd(), 'test/.tmp')
  await fs.mkdir(tmpRoot, { recursive: true })
  const base = await fs.mkdtemp(path.join(tmpRoot, 'glob-guard-'))
  await copyDir(fixtureDir, base)
  return base
}

export function normalizeForSnapshot(text: string, rootDir: string): string {
  const normalizedRoot = rootDir.replace(/\\/g, '/')
  return text.replaceAll(normalizedRoot, '<root>')
}
