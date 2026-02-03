// glob-guard:required
export const steps = import.meta.glob<{ default: unknown }>('./steps/*.ts')
