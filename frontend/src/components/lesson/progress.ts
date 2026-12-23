import type { ItemProgress } from '../../../../shared/api'
import { isInteractive, type Block } from '../../../../shared/lessons'

export type PartState = 'done' | 'started' | 'todo'

/**
 * How far the person is through each part of a lesson. A part with questions is done once every
 * question has been answered, started once one has. A part without questions counts as done once
 * a later part is started, since you have read past it.
 */
export function partStates(parts: Block[][], items: Partial<Record<string, ItemProgress>>): PartState[] {
  const own = parts.map((blocks): PartState | null => {
    const questions = blocks.filter(isInteractive)
    if (!questions.length) return null
    const answered = questions.filter((q) => (items[q.id]?.attempts ?? 0) > 0).length
    return answered === questions.length ? 'done' : answered ? 'started' : 'todo'
  })
  return own.map((state, i) => state ?? (own.slice(i + 1).some((later) => later && later !== 'todo') ? 'done' : 'todo'))
}
