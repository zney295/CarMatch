import { readLevels, type Level } from './rules.ts'
import { validLibrary } from './remix.ts'
import { defaults, layoutKey, parsePolicy, sourceKey, type Library, type Policy } from './policy.ts'
import catalog from './approved.json' with { type: 'json' }

type Pack = { layout: string; randomization: Policy; library: Library }

// A completely empty grid is a placeholder. Keep every authored tile for validation.
export function isBlank(level: Level) {
  return !level.rotary && level.rows.every((row) => /^\.+$/.test(row))
}

// A bundled preset describes only its original board. Hand-tuned policies survive edits.
export function invalidateLibrary(level: Level) {
  if (!level.library || level.library.source === sourceKey(level)) return
  const bundled = (catalog as Pack[]).find((p) => p.library.source === level.library!.source)
  if (
    bundled &&
    bundled.layout !== layoutKey(level) &&
    JSON.stringify(level.randomization) === JSON.stringify(bundled.randomization)
  )
    level.randomization = structuredClone(defaults)
  delete level.library
}

// Existing saves take their policy from the bundled catalog only for an exact
// layout match. Explicit editor choices always win, even if the pack is empty.
export function readBook(input: unknown, drafts = false) {
  const levels = readLevels(input, drafts)
  const entries = input as Level[]
  levels.forEach((l, i) => {
    const record =
      l.randomization || entries[i].library
        ? entries[i]
        : (catalog as Pack[]).find((p) => p.layout === layoutKey(l))
    if (!record) return
    l.randomization ??= parsePolicy(record.randomization ?? defaults)
    if (record.library && validLibrary(l, record.library)) l.library = structuredClone(record.library)
  })
  return levels
}
