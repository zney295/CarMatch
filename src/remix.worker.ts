import { remix } from './remix'
import { autoLibrary } from './generator'
import type { Level } from './rules'

self.onmessage = ({ data }: MessageEvent<{ level: Level; previous: string }>) => {
  // Plain JSON levels may not have gone through the editor's publication step.
  const library = autoLibrary(data.level, 800)
  if (library) data.level.library = library
  self.postMessage({ level: remix(data.level, data.previous), library })
}
