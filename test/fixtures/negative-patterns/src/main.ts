// glob-guard:required
export const steps = import.meta.glob(['./steps/*.ts', '!**/a.ts'])
