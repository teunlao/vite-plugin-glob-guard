import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  cjsInterop: true,
  sourcemap: true,
  clean: true,
  splitting: false,
  target: 'node20',
  outDir: 'dist',
  footer: {
    js: "if (typeof module !== 'undefined' && module.exports && module.exports.default) { module.exports = module.exports.default }\n",
  },
})
