// Notes & edits: write a note about the lesson, one block or a selected passage; Claude replies and
// may suggest an edit, shown as a diff. Accepting saves a new version. Each note is a conversation
// of its own, folded once it is not the one in view. Also the version history, with restore.
import { useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import type { ConversationView, LessonPatchView, LessonView, PatchChange } from '../../../shared/api'
import type { Block } from '../../../shared/lessons'
import { api, useAction, useApi } from '../api'
import { BlockPreview, blockKind } from './lesson/BlockPreview'
import { Markdown } from './lesson/Markdown'
import { PanelTab } from './PanelTab'
import { formatDateTime } from './status'

const blockLabel = (b: Block | undefined) => (b ? ('title' in b ? b.title : blockKind(b)) : 'a block')

export function CoauthorPanel({
  lesson,
  blockId,
  draft,
  quote,
  setBlockId,
  clearQuote,
  aiAvailable,
  minimized,
  setMinimized,
}: {
  lesson: LessonView
  blockId: string | null
  /** Text to start the note with, e.g. from Discuss on a question. */
  draft?: string
  /** The passage the person selected before choosing Edit this. */
  quote?: string
  setBlockId: (id: string | null) => void
  clearQuote: () => void
  aiAvailable: boolean
  /** Minimised, the panel stays mounted (keeping drafts and replies in progress) behind a tab. */
  minimized: boolean
  setMinimized: (m: boolean) => void
}) {
  const { data: conversations, error } = useApi<ConversationView[]>(`/lessons/${lesson.id}/conversations`)
  const [tab, setTab] = useState<'notes' | 'history'>('notes')
  // Notes and replies waiting on Claude, and replies that arrived while minimised, show on the tab.
  const [working, setWorking] = useState(0)
  const messageCount = (conversations ?? []).reduce((n, c) => n + c.messages.length, 0)
  const [seen, setSeen] = useState<number | null>(null)
  const pendingEdit = (conversations ?? []).some((c) => c.messages.some((m) => m.patch?.status === 'pending' && !m.patch.stale))

  useEffect(() => {
    // The Ask panel sits on top; Escape minimises that one first.
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('.ask-panel:not(.minimized)') && setMinimized(true)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setMinimized])
  useEffect(() => {
    if (blockId || quote) setTab('notes')
  }, [blockId, quote])
  useEffect(() => {
    if (!minimized && conversations) setSeen(messageCount)
  }, [minimized, conversations, messageCount])
  const unread = seen !== null && messageCount > seen

  return (
    <>
      {minimized && (
        <PanelTab
          label="✎ Notes & edits"
          highlight={unread}
          onOpen={() => setMinimized(false)}
          status={
            working > 0 ? <span className="spinner" aria-label="Claude is replying" /> : unread ? <b>New reply</b> : pendingEdit && <small>edit to review</small>
          }
        />
      )}
      <aside className={`panel coauthor ${minimized ? 'minimized' : ''}`} aria-label="Notes and edits">
        <div className="panel-head">
          <div className="tabs" role="tablist">
            <button className={tab === 'notes' ? 'active' : ''} onClick={() => setTab('notes')}>
              Notes & edits
            </button>
            <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>
              History · v{lesson.version.version_no}
            </button>
          </div>
          <button className="icon-btn minimise" onClick={() => setMinimized(true)} aria-label="Minimise" title="Minimise to read the lesson; your notes stay">
            ›
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        {tab === 'notes' ? (
          <Notes
            lesson={lesson}
            conversations={conversations ?? []}
            blockId={blockId}
            draft={draft}
            quote={quote}
            setBlockId={setBlockId}
            clearQuote={clearQuote}
            aiAvailable={aiAvailable}
            setWorking={setWorking}
          />
        ) : (
          <History lesson={lesson} />
        )}
      </aside>
    </>
  )
}

/** Counts this component's request towards the panel's "Claude is replying" while it runs. */
function useReportBusy(busy: boolean, setWorking: Dispatch<SetStateAction<number>>) {
  useEffect(() => {
    if (!busy) return
    setWorking((n) => n + 1)
    return () => setWorking((n) => n - 1)
  }, [busy, setWorking])
}

/** One-click requests for a selected passage. */
const EDIT_STARTERS = ['Extend this', 'Explain this more simply', 'Add a concrete example', 'Add a question on this']

const EDIT_LABELS: Record<LessonPatchView['status'], string> = {
  pending: 'edit to review',
  accepted: 'accepted',
  rejected: 'rejected',
  superseded: 'replaced',
  failed: 'failed',
}

function Notes({
  lesson,
  conversations,
  blockId,
  draft,
  quote,
  setBlockId,
  clearQuote,
  aiAvailable,
  setWorking,
}: {
  lesson: LessonView
  conversations: ConversationView[]
  blockId: string | null
  draft?: string
  quote?: string
  setBlockId: (id: string | null) => void
  clearQuote: () => void
  aiAvailable: boolean
  setWorking: Dispatch<SetStateAction<number>>
}) {
  const [text, setText] = useState(draft ?? '')
  // undefined: the newest conversation is open; null: all folded.
  const [openId, setOpenId] = useState<string | null | undefined>(undefined)
  const { busy, error, run } = useAction()
  useReportBusy(busy, setWorking)
  const input = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (draft) setText(draft)
  }, [draft, blockId])
  useEffect(() => {
    if (draft || quote || blockId) input.current?.focus()
  }, [draft, quote, blockId])
  const byId = new Map(lesson.blocks.map((b) => [b.id, b]))
  const send = async (message: string) => {
    if (!message.trim() || busy) return
    if (await run(() => api.post(`/lessons/${lesson.id}/conversations`, { message, block_id: blockId, quote: quote ?? null }))) {
      setText('')
      setBlockId(null)
      setOpenId(undefined)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void send(text)
  }
  const open = openId === undefined ? conversations[0]?.id : openId
  return (
    <div className="stack">
      <p className="small muted">
        Write a note about the lesson, use <b>Note</b> on any block, or select text and choose <b>Edit this</b>. Each note
        is its own conversation. Claude replies and may suggest an edit; nothing changes until you accept it. Your notes
        also shape future lessons on this topic.
      </p>
      <form className="stack note-form" onSubmit={submit}>
        {blockId && (
          <span className="chip">
            About: {blockLabel(byId.get(blockId))}
            <button type="button" onClick={() => setBlockId(null)} aria-label="Note on the whole lesson">
              ×
            </button>
          </span>
        )}
        {quote && (
          <>
            <div className="ask-quote-row">
              <blockquote className="ask-quote">{quote}</blockquote>
              <button type="button" className="icon-btn" onClick={clearQuote} aria-label="Remove the selected text">
                ×
              </button>
            </div>
            {aiAvailable && (
              <div className="chip-row">
                {EDIT_STARTERS.map((s) => (
                  <button key={s} type="button" className="chip ask-chip" disabled={busy} onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        <textarea
          ref={input}
          rows={3}
          value={text}
          disabled={busy || !aiAvailable}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e)
          }}
          placeholder={
            !aiAvailable
              ? 'Set ANTHROPIC_API_KEY to co-author lessons with Claude'
              : quote
                ? 'What should change here? e.g. "Extend this with a dbt example"'
                : 'e.g. "Too abstract, use a BigQuery MERGE example" or "Add a trick question about late events"'
          }
        />
        <div>
          <button className="btn small primary" disabled={busy || !aiAvailable || !text.trim()}>
            Send note
          </button>
        </div>
        {busy && (
          <p className="working">
            <span className="spinner" /> Claude is reading the lesson and drafting a reply.
          </p>
        )}
        {error && <p className="error">{error}</p>}
      </form>
      {conversations.length > 0 && (
        <div className="conversations">
          {conversations.map((c) => (
            <Conversation
              key={c.id}
              lesson={lesson}
              conversation={c}
              open={c.id === open}
              onToggle={() => setOpenId(c.id === open ? null : c.id)}
              aiAvailable={aiAvailable}
              setWorking={setWorking}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function Conversation({
  lesson,
  conversation,
  open,
  onToggle,
  aiAvailable,
  setWorking,
}: {
  lesson: LessonView
  conversation: ConversationView
  open: boolean
  onToggle: () => void
  aiAvailable: boolean
  setWorking: Dispatch<SetStateAction<number>>
}) {
  const [text, setText] = useState('')
  const { busy, error, run } = useAction()
  useReportBusy(busy, setWorking)
  const byId = new Map(lesson.blocks.map((b) => [b.id, b]))
  const { messages } = conversation
  const first = messages[0]
  const edit = messages.findLast((m) => m.patch)?.patch
  const followUps = messages.filter((m) => m.role === 'user').length - 1
  const reply = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim() || busy) return
    if (await run(() => api.post(`/lessons/${lesson.id}/conversations`, { message: text, conversation_id: conversation.id }))) setText('')
  }
  return (
    <div className={`conversation ${open ? 'open' : ''}`}>
      <button className="conversation-head" onClick={onToggle} aria-expanded={open}>
        <span className="conversation-meta">
          <span>
            {formatDateTime(conversation.created_at)}
            {first.block_id && ` · ${blockLabel(byId.get(first.block_id))}`}
            {followUps > 0 && ` · ${followUps} follow-up${followUps === 1 ? '' : 's'}`}
          </span>
          <span className={`tag ${edit?.status ?? 'none'}`}>{edit ? EDIT_LABELS[edit.status] : 'no edit'}</span>
        </span>
        <span className="conversation-title">{first.quote ? `“${first.quote}” · ${first.content}` : first.content}</span>
      </button>
      {open && (
        <div className="stack conversation-body">
          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="chat-msg user">
                {m.block_id && <span className="card-label">On {blockLabel(byId.get(m.block_id))}</span>}
                {m.quote && <blockquote className="ask-quote">{m.quote}</blockquote>}
                {m.content}
              </div>
            ) : (
              <div key={m.id} className="chat-msg assistant">
                <Markdown text={m.content} />
                {m.patch && <PatchCard patch={m.patch} />}
              </div>
            ),
          )}
          {busy && (
            <p className="working">
              <span className="spinner" /> Claude is reading the lesson and drafting a reply.
            </p>
          )}
          {aiAvailable && (
            <form className="row reply-form" onSubmit={reply}>
              <textarea
                rows={1}
                value={text}
                disabled={busy}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) reply(e)
                }}
                placeholder='Follow up, e.g. "shorter" or "use a dbt example instead"'
              />
              <button className="btn small" disabled={busy || !text.trim()}>
                Reply
              </button>
            </form>
          )}
          {error && <p className="error">{error}</p>}
        </div>
      )}
    </div>
  )
}

const CHANGE_LABELS: Record<PatchChange['kind'], string> = { changed: 'Changed', added: 'Added', removed: 'Removed', moved: 'Moved' }
const SCHEDULE_LABELS = {
  kept: 'review history kept',
  reset: 'review schedule restarts',
  new: 'new question',
  retired: 'reviews stop',
}

function PatchCard({ patch }: { patch: LessonPatchView }) {
  const { busy, error, run } = useAction()
  const pending = patch.status === 'pending'
  return (
    <div className={`patch ${patch.status}`}>
      <div className="row">
        <b>Suggested edit: {patch.change_note}</b>
        {!pending && <span className={`tag ${patch.status}`}>{patch.status}</span>}
      </div>
      {patch.changes.map((c, i) => (
        <div key={i} className={`change ${c.kind}`}>
          <div className="change-head">
            <span className="kind">{CHANGE_LABELS[c.kind]}</span>
            <span className="small muted">{c.kind === 'moved' ? `${blockLabel(c.before ?? undefined)} → ${c.where}` : c.where}</span>
            {c.schedule && <span className={`schedule ${c.schedule}`}>{SCHEDULE_LABELS[c.schedule]}</span>}
          </div>
          {c.kind === 'changed' ? (
            <div className="before-after">
              {c.before && (
                <div className="before">
                  <BlockPreview block={c.before} />
                </div>
              )}
              {c.after && (
                <div className="after">
                  <BlockPreview block={c.after} />
                </div>
              )}
            </div>
          ) : c.kind !== 'moved' && (c.after ?? c.before) ? (
            <div className={c.kind === 'added' ? 'after' : 'before'}>
              <BlockPreview block={(c.after ?? c.before)!} />
            </div>
          ) : null}
        </div>
      ))}
      {pending && patch.stale && (
        <p className="notice">The lesson has changed since this was suggested. Reply below for a fresh edit.</p>
      )}
      {pending && !patch.stale && (
        <div className="row">
          <button className="btn small primary" disabled={busy} onClick={() => run(() => api.post(`/proposals/${patch.proposal_id}/accept`))}>
            Accept: save as v{patch.base_version_no + 1}
          </button>
          <button className="btn small" disabled={busy} onClick={() => run(() => api.post(`/proposals/${patch.proposal_id}/reject`))}>
            Reject
          </button>
        </div>
      )}
      {patch.decision_note && <p className="small muted">{patch.decision_note}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  )
}

function History({ lesson }: { lesson: LessonView }) {
  const { busy, error, run } = useAction()
  const restore = (versionId: string, no: number) => {
    if (confirm(`Restore version ${no}? This saves a copy of it as a new version; nothing is deleted.`)) {
      void run(() => api.post(`/lessons/${lesson.id}/versions/${versionId}/restore`))
    }
  }
  return (
    <div className="stack">
      <p className="small muted">
        Every edit is a new version. Restoring copies an older version forward. Questions that keep their id keep their
        review history.
      </p>
      <ul className="timeline">
        {lesson.versions.map((v) => (
          <li key={v.id}>
            <time dateTime={v.created_at}>{formatDateTime(v.created_at)}</time>
            <span className="grow">
              <b>v{v.version_no}</b> · {v.created_by === 'ai' ? 'Claude' : 'you'} · {v.questionCount} question
              {v.questionCount === 1 ? '' : 's'}
              {v.change_note && <div className="small muted">{v.change_note}</div>}
            </span>
            {v.id === lesson.version.id ? (
              <span className="tag accepted">current</span>
            ) : (
              <button className="btn small" disabled={busy} onClick={() => restore(v.id, v.version_no)}>
                Restore
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="error">{error}</p>}
    </div>
  )
}
