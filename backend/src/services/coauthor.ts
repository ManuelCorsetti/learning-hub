// Co-authoring: each note on a lesson starts a conversation, and follow-ups continue it. Claude's
// suggested edits are lesson_patch proposals, so nothing changes until you accept one.
import type { ChatRole } from '../../../shared/domain'
import type { ChatMessageView, ConversationView, LessonPatchView } from '../../../shared/api'
import type { ProposalPayload } from '../../../shared/proposals'
import { all, get, run, type Db } from '../db/connection'
import { newId, notFound, nowIso } from '../lib'
import { describePatch } from './lessonPatch'
import { latestVersion, versionBlocks, type LessonVersionRow } from './lessons'

interface MessageRow {
  id: string
  thread_id: string
  role: ChatRole
  content: string
  quote: string | null
  block_id: string | null
  proposal_id: string | null
  ai_run_id: string | null
  created_at: string
}

export function startConversation(db: Db, lessonId: string): string {
  const id = newId()
  run(db, 'INSERT INTO chat_threads (id, lesson_id, created_at) VALUES (?, ?, ?)', id, lessonId, nowIso())
  return id
}

export function requireConversation(db: Db, lessonId: string, conversationId: string): void {
  const row = get(db, 'SELECT 1 FROM chat_threads WHERE id = ? AND lesson_id = ? AND archived_at IS NULL', conversationId, lessonId)
  if (!row) throw notFound('Conversation')
}

export function addMessage(
  db: Db,
  conversationId: string,
  message: { role: ChatRole; content: string; quote?: string | null; block_id?: string | null; proposal_id?: string | null; ai_run_id?: string | null },
): string {
  const id = newId()
  run(
    db,
    `INSERT INTO chat_messages (id, thread_id, role, content, quote, block_id, proposal_id, ai_run_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    conversationId,
    message.role,
    message.content,
    message.quote ?? null,
    message.block_id ?? null,
    message.proposal_id ?? null,
    message.ai_run_id ?? null,
    nowIso(),
  )
  return id
}

export function lessonPatchView(db: Db, proposalId: string): LessonPatchView {
  const row = get<{ id: string; status: LessonPatchView['status']; payload_json: string; decision_note: string | null }>(
    db,
    "SELECT id, status, payload_json, decision_note FROM proposals WHERE id = ? AND kind = 'lesson_patch'",
    proposalId,
  )
  if (!row) throw notFound('Lesson edit')
  const payload = JSON.parse(row.payload_json) as ProposalPayload<'lesson_patch'>
  const base = get<LessonVersionRow>(db, 'SELECT * FROM lesson_versions WHERE id = ?', payload.base_version_id)!
  return {
    proposal_id: row.id,
    status: row.status,
    change_note: payload.change_note,
    base_version_no: base.version_no,
    stale: latestVersion(db, payload.lesson_id).id !== base.id,
    changes: describePatch(versionBlocks(base), payload.ops),
    decision_note: row.decision_note,
  }
}

const toView = (db: Db, m: MessageRow): ChatMessageView => ({
  id: m.id,
  role: m.role,
  content: m.content,
  quote: m.quote,
  block_id: m.block_id,
  created_at: m.created_at,
  patch: m.proposal_id ? lessonPatchView(db, m.proposal_id) : null,
})

export function conversationMessages(db: Db, conversationId: string): ChatMessageView[] {
  return all<MessageRow>(db, 'SELECT * FROM chat_messages WHERE thread_id = ? ORDER BY created_at, id', conversationId).map((m) => toView(db, m))
}

/** The lesson's conversations, newest first. */
export function listConversations(db: Db, lessonId: string): ConversationView[] {
  const rows = all<MessageRow & { started_at: string }>(
    db,
    `SELECT m.*, t.created_at AS started_at FROM chat_messages m JOIN chat_threads t ON t.id = m.thread_id
     WHERE t.lesson_id = ? AND t.archived_at IS NULL
     ORDER BY t.created_at DESC, t.id DESC, m.created_at, m.id`,
    lessonId,
  )
  const conversations: ConversationView[] = []
  for (const m of rows) {
    if (conversations.at(-1)?.id !== m.thread_id) conversations.push({ id: m.thread_id, created_at: m.started_at, messages: [] })
    conversations.at(-1)!.messages.push(toView(db, m))
  }
  return conversations
}

/** An older suggested edit for the same lesson is replaced by the newest one. */
export function supersedeLessonPatches(db: Db, lessonId: string, exceptId: string): number {
  return run(
    db,
    `UPDATE proposals SET status = 'superseded', decided_at = ?, decision_note = 'Replaced by a newer suggestion'
     WHERE kind = 'lesson_patch' AND status = 'pending' AND target_id = ? AND id <> ?`,
    nowIso(),
    lessonId,
    exceptId,
  )
}

/** Your notes on a topic's lessons, newest first, so new lessons for the topic take them into account. */
export function topicNotes(db: Db, topicId: string, limit = 20): { lesson: string; note: string }[] {
  return all<{ lesson: string; note: string }>(
    db,
    `SELECT l.title AS lesson, m.content AS note FROM chat_messages m
     JOIN chat_threads t ON t.id = m.thread_id
     JOIN lessons l ON l.id = t.lesson_id
     WHERE l.topic_id = ? AND m.role = 'user' ORDER BY m.created_at DESC LIMIT ?`,
    topicId,
    limit,
  )
}
