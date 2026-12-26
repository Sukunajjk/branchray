import type { Project, Review, Snapshot } from '../core/model'
import { review } from '../core/review'
import { readLocal, type Selection } from './local'

export type Input = Snapshot | Selection
export interface Job {
  head: Input
  base?: Input
}
export interface Result {
  project: Project
  review: Review
}
export type Progress = { stage: string } | { error: string } | Result

function send(message: Progress) {
  self.postMessage(message)
}

const read = (input: Input, ref: string) => ('kind' in input ? readLocal(input, ref) : input)

self.onmessage = async ({ data }: { data: Job }) => {
  try {
    send({ stage: 'Reading source files' })
    const head = await read(data.head, 'Working tree')
    const base = data.base ? await read(data.base, 'Base') : undefined
    const project = { head, base }
    send({
      stage: 'Indexing ' + (head.files.length + (base?.files.length ?? 0)).toLocaleString() + ' files',
    })
    const result = review(project)
    send({ project, review: result })
  } catch (error) {
    send({ error: error instanceof Error ? error.message : 'Could not read the selected project.' })
  }
}
