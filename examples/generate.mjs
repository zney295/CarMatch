// Authoring tool for the four bundled boards. It never writes to public/.
import fs from 'node:fs'
import { readLevels } from '../src/rules.ts'
import { defaults, layoutKey, parsePolicy } from '../src/policy.ts'
import { generate, verify } from '../src/generator.ts'

const config = [
  { mode: 1, minTray: 3, maxTray: 3, randomMin: 100, greedyMin: 100, safeMin: 3 },
  { mode: 1, minTray: 3, maxTray: 3, randomMin: 100, greedyMin: 100, safeMin: 3 },
  { mode: 2, minTray: 5, maxTray: 5, randomMin: 83, randomMax: 94, greedyMin: 90, safeMin: 2 },
  { mode: 2, minTray: 3, maxTray: 3, randomMin: 62, randomMax: 73, greedyMin: 90, safeMin: 5 },
]
const levels = readLevels(JSON.parse(fs.readFileSync(new URL('./bundled.json', import.meta.url), 'utf8')))
const packs = levels.slice(0, config.length).map((level, i) => {
  level.randomization = parsePolicy({ ...defaults, ...config[i] })
  level.library = generate(level)
  if (verify(level) !== 'solved') throw Error('Invalid pack ' + level.id)
  console.log(level.id, level.library.variants.length, level.library.attempts, level.library.base.stats)
  return { layout: layoutKey(level), randomization: level.randomization, library: level.library }
})
fs.writeFileSync(new URL('../src/approved.json', import.meta.url), JSON.stringify(packs, null, 2) + '\n')
