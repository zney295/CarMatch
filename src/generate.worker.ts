import { prepareLibrary, generate, measure, verify } from './generator.ts'
import { solve } from './solver.ts'
import { initial } from './rules.ts'

self.onmessage = ({ data: { job, level } }) => {
  try {
    if (job === 'verify') {
      const library = prepareLibrary(level)
      // Each generated candidate was just solved, scored and replayed in this worker.
      return self.postMessage({ outcome: library ? 'solved' : verify(level), library })
    }
    if (job === 'generate') {
      const library = generate(level, (attempt, accepted) => self.postMessage({ attempt, accepted }))
      return self.postMessage({ library })
    }
    const analysis = solve(initial(level))
    self.postMessage({ analysis, stats: measure(level, analysis) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
