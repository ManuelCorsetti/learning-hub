import { describe, expect, it } from 'vitest'
import type { ItemProgress } from '../../shared/api'
import type { Block } from '../../shared/lessons'
import { partStates } from '../../frontend/src/components/lesson/progress'

const concept = (id: string): Block => ({ type: 'concept', id, title: id, body_markdown: 'Text', callout: null })
const tf = (id: string): Block => ({ type: 'quiz_true_false', id, statement: 'S', answer: true, pitfall_note: 'P' })
const answered = (...ids: string[]) =>
  Object.fromEntries(ids.map((id) => [id, { review_item_id: id, is_scheduled: true, attempts: 1, last_correct: true, state: 'review', due_at: null } satisfies ItemProgress]))

describe('lesson progress', () => {
  const parts = [[concept('intro')], [concept('c1'), tf('q1'), tf('q2')], [concept('c2'), tf('q3')], [concept('c3')], [concept('c4'), tf('q4')]]

  it('marks a part done when every question is answered, started when some are', () => {
    expect(partStates(parts, answered('q1'))).toEqual(['done', 'started', 'todo', 'todo', 'todo'])
    expect(partStates(parts, answered('q1', 'q2', 'q3'))).toEqual(['done', 'done', 'done', 'todo', 'todo'])
  })

  it('counts a part without questions as read once a later part is started', () => {
    expect(partStates(parts, {})).toEqual(['todo', 'todo', 'todo', 'todo', 'todo'])
    expect(partStates(parts, answered('q4'))).toEqual(['done', 'todo', 'todo', 'done', 'done'])
  })

  it('ignores unanswered progress rows', () => {
    const unanswered = { q1: { ...answered('q1').q1, attempts: 0 } }
    expect(partStates([[tf('q1')]], unanswered)).toEqual(['todo'])
  })
})
