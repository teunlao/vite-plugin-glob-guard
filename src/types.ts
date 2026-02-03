export interface GlobGuardOptions {
  /**
   * Which call sites should be enforced.
   * - 'annotated': only those with a glob-guard:required annotation
   * - 'all': every import.meta.glob call must match at least 1 file
   */
  mode?: 'annotated' | 'all'

  /** Fail the build on required empty globs. Default: true */
  failOnBuild?: boolean

  /** Warn (or fail) during dev server. Default: false */
  checkOnServe?: boolean

  /** If true and checkOnServe enabled, fail dev server start. Default: false */
  failOnServe?: boolean

  /** Optional JSON report of resolved globs and matches */
  report?: false | true | { file: string }

  /** Ignore importer ids (e.g. virtual modules). Optional */
  ignoreImporters?: (string | RegExp)[]
}
