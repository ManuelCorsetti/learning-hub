// Request schemas (validated on the server) and response shapes (used by the UI).
import { z } from 'zod'
import {
  CONFIDENCES,
  GOAL_STATUSES,
  LESSON_LEVELS,
  LINK_TYPES,
  MODELS,
  RESOURCE_KINDS,
  STUDY_SESSION_KINDS,
  TOPIC_STATUSES,
  type Actor,
  type ChatRole,
  type GoalStatus,
  type LessonAuthor,
  type LessonLevel,
  type LessonOrigin,
  type LessonRequestStatus,
  type LinkType,
  type ProposalKind,
  type ProposalStatus,
  type Rating,
  type ResourceKind,
  type ReviewState,
  type TopicEventType,
  type TopicStatus,
} from './domain'
import type { Block, InteractiveBlock } from './lessons'

const text = z.string().trim()
const optionalText = text.nullable().optional()

// ---------- Requests ----------

export const CreateAreaInput = z.object({
  name: text.min(1).max(80),
  summary: optionalText,
})
export const UpdateAreaInput = z.object({
  name: text.min(1).max(80).optional(),
  summary: optionalText,
  position: z.number().int().min(0).optional(),
})

export const CreateTopicInput = z.object({
  title: text.min(1).max(120),
  summary: optionalText,
  why_i_care: optionalText,
  area_id: z.string().nullable().optional(),
})
export const UpdateTopicInput = z.object({
  title: text.min(1).max(120).optional(),
  summary: optionalText,
  why_i_care: optionalText,
  area_id: z.string().nullable().optional(),
})
export const SetStatusInput = z.object({
  status: z.enum(TOPIC_STATUSES),
  note: optionalText,
})
export const MergeTopicInput = z.object({ merge_topic_id: z.string() })

export const CreateLinkInput = z.object({
  from_topic_id: z.string(),
  to_topic_id: z.string(),
  link_type: z.enum(LINK_TYPES),
  rationale: optionalText,
})

export const CreateGoalInput = z.object({
  title: text.min(1).max(160),
  description: optionalText,
  target_date: z.iso.date().nullable().optional(),
})
export const UpdateGoalInput = z.object({
  title: text.min(1).max(160).optional(),
  description: optionalText,
  target_date: z.iso.date().nullable().optional(),
  status: z.enum(GOAL_STATUSES).optional(),
})
export const LinkGoalInput = z.object({ goal_id: z.string() })

export const CreateResourceInput = z
  .object({
    kind: z.enum(RESOURCE_KINDS),
    title: text.min(1).max(200),
    url: text.url().nullable().optional(),
    note: optionalText,
  })
  .refine((r) => r.url || r.note, { message: 'A resource needs a URL or a note' })

export const StartSessionInput = z.object({
  kind: z.enum(STUDY_SESSION_KINDS),
  lesson_version_id: z.string().nullable().optional(),
})
export const AttemptInput = z.object({
  session_id: z.string(),
  review_item_id: z.string(),
  /** Any JSON; checked against the block's answer schema on the server. */
  answer: z.unknown(),
  confidence: z.union(CONFIDENCES.map((c) => z.literal(c))).nullable().optional(),
  duration_ms: z.number().int().min(0).nullable().optional(),
})

const profileField = z.string().max(4000)
export const Profile = z.object({
  about: profileField,
  stack: profileField,
  goals: profileField,
  preferences: profileField,
})
export type Profile = z.infer<typeof Profile>
export const UpdateSettingsInput = z.object({
  model: z.enum(MODELS).optional(),
  profile: Profile.partial().optional(),
})

export const StartLessonRequestInput = z.object({
  level: z.enum(LESSON_LEVELS).nullable().optional(),
  brief: z.string().trim().max(4000).nullable().optional(),
})
/** A note on a lesson. Without conversation_id it starts a new conversation. */
export const LessonMessageInput = z.object({
  message: z.string().trim().min(1).max(4000),
  block_id: z.string().nullable().optional(),
  /** The passage the person selected, when the note is about it. */
  quote: z.string().trim().max(4000).nullable().optional(),
  conversation_id: z.string().nullable().optional(),
})

/** A question about text the person selected anywhere in the app, with the page it came from. */
export const AskInput = z.object({
  selection: z.string().trim().min(1).max(4000),
  question: z.string().trim().min(1).max(2000),
  context: z.object({
    lesson_id: z.string().nullable().optional(),
    block_id: z.string().nullable().optional(),
    topic_id: z.string().nullable().optional(),
    area_id: z.string().nullable().optional(),
  }),
  history: z
    .array(z.object({ selection: z.string().max(4000), question: z.string().max(2000), answer: z.string().max(6000) }))
    .max(8)
    .default([]),
})
export type AskInput = z.infer<typeof AskInput>

export interface AskAnswer {
  answer: string
  follow_ups: string[]
  run_id: string
}

export const LessonRequestReplyInput = z.object({ message: z.string().trim().min(1).max(4000) })

export const CaptureInput = z.object({ text: text.min(3).max(20000) })
export const AcceptManyInput = z.object({ ids: z.array(z.string()).min(1) })

// ---------- Responses ----------

export interface Measurement {
  /** 0–1, or null when the topic has nothing to test yet ("not measured"). */
  mastery: number | null
  coverage: number | null
  retention: number | null
  derived: TopicStatus
  reviewsDue: number
}

export interface TopicStatusInfo {
  effective: TopicStatus
  derived: TopicStatus
  override: TopicStatus | null
  overrideNote: string | null
  mastery: number | null
  reviewsDue: number
}

export interface TopicListItem {
  id: string
  title: string
  summary: string | null
  area_id: string | null
  /** The topic this is a sub-topic of, if any. */
  parent_id: string | null
  status: TopicStatusInfo
  created_at: string
}

export interface AreaSummary {
  id: string
  name: string
  summary: string | null
  position: number
  counts: Record<TopicStatus, number>
  topicCount: number
  chips: string[]
  pendingProposals: number
  mastery: number | null
}

export interface HomeData {
  areas: AreaSummary[]
  inboxCount: number
  topicCount: number
  pendingProposals: number
  reviewsDue: number
  aiAvailable: boolean
  model: string
}

export interface LinkView {
  id: string
  from_topic_id: string
  to_topic_id: string
  link_type: LinkType
  rationale: string | null
  other: { id: string; title: string; area_id: string | null }
  direction: 'out' | 'in'
}

export interface GoalView {
  id: string
  title: string
  description: string | null
  target_date: string | null
  status: GoalStatus
  topics: { id: string; title: string }[]
}

export interface ResourceView {
  id: string
  kind: ResourceKind
  title: string
  url: string | null
  note: string | null
  created_at: string
}

export interface TopicEventView {
  id: string
  event_type: TopicEventType
  from_value: string | null
  to_value: string | null
  actor: Actor
  created_at: string
}

export interface TopicDetail extends TopicListItem {
  why_i_care: string | null
  area: { id: string; name: string } | null
  archived_at: string | null
  merged_into_id: string | null
  links: LinkView[]
  goals: { id: string; title: string; status: GoalStatus }[]
  resources: ResourceView[]
  events: TopicEventView[]
  measurement: Measurement
  lessons: LessonSummary[]
  parent: { id: string; title: string } | null
  /** In learning order: prerequisites between sub-topics first. */
  subtopics: SubtopicItem[]
}

export interface SubtopicItem extends TopicListItem {
  /** The first sub-topic that is not solid and whose prerequisites are solid. */
  next: boolean
  /** Titles of sibling sub-topics this one needs first. */
  prereqs: string[]
}

export interface AreaDetail {
  area: { id: string; name: string; summary: string | null; position: number } | null
  topics: TopicListItem[]
}

export interface GraphNode {
  id: string
  kind: 'topic' | 'goal'
  label: string
  status: TopicStatus | null
  external: boolean
  areaName: string | null
}
export interface GraphEdge {
  id: string
  source: string
  target: string
  kind: LinkType | 'serves_goal'
}
export interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export interface ProposalView {
  id: string
  kind: ProposalKind
  status: ProposalStatus
  description: string
  /** Extra context, e.g. the summary of a proposed topic. */
  detail: string | null
  rationale: string | null
  depends_on_id: string | null
  area_id: string | null
  /** For lesson edits: the lesson to open to see the diff. */
  lesson_id: string | null
  decision_note: string | null
  created_at: string
  decided_at: string | null
}

export interface ProposalGroup {
  ai_run_id: string | null
  task: string | null
  created_at: string
  /** Optimise runs: what Claude read in your answers. */
  observations: string[]
  proposals: ProposalView[]
}

export interface NextUpItem {
  topic_id: string
  title: string
  area_id: string | null
  areaName: string | null
  score: number
  factors: {
    prereqs: string[]
    prereqReady: number
    unmetPrereqs: string[]
    unlocks: string[]
    goals: string[]
    learning: boolean
    reviewsDue: number
  }
  why: string | null
  fallbackWhy: string
}

export interface AcceptResult {
  id: string
  status: ProposalStatus
  decision_note: string | null
}

export interface LessonSummary {
  id: string
  title: string
  origin: LessonOrigin
  /** From the Build lesson request, when there was one. */
  level: LessonLevel | null
  brief: string | null
  version_no: number
  updated_at: string
  /** Scheduled (testable) blocks in the latest version. */
  questionCount: number
  hasProject: boolean
}

export interface ItemProgress {
  review_item_id: string
  is_scheduled: boolean
  attempts: number
  last_correct: boolean | null
  state: ReviewState | null
  due_at: string | null
}

export interface LessonView {
  id: string
  title: string
  origin: LessonOrigin
  archived_at: string | null
  topic: { id: string; title: string; area: { id: string; name: string } | null; parent: { id: string; title: string } | null }
  version: { id: string; version_no: number; created_by: LessonAuthor; change_note: string | null; created_at: string }
  /** Newest first. */
  versions: LessonVersionSummary[]
  blocks: Block[]
  /** Keyed by block id; only interactive blocks have an entry. */
  items: Record<string, ItemProgress>
  measurement: Measurement
}

export interface AttemptResult {
  attempt_id: string
  is_correct: boolean | null
  score: number
  rating: Rating | null
  confidently_wrong: boolean
  /** One line from Claude when it graded a free-text answer the exact check had marked wrong; else null. */
  feedback: string | null
  ai_graded: boolean
  /** Next due date, or null for blocks that are not scheduled. */
  due_at: string | null
  state: ReviewState | null
  /** Topics whose override measurement just caught up with. */
  resolvedTopics: string[]
}

export interface PracticeItem {
  review_item_id: string
  lesson_id: string
  lesson_title: string
  topic_id: string
  topic_title: string
  lesson_version_id: string
  block: InteractiveBlock
  state: ReviewState
  due_at: string
  lapses: number
}

export interface PracticeData {
  due: PracticeItem[]
  /** When the next item not yet due comes up, if any. */
  nextDueAt: string | null
}

export interface SettingsView {
  model: string
  defaultModel: string
  models: string[]
  profile: Profile
}

export interface LessonPlan {
  title: string
  /** One or two sentences: what the lesson covers and what it builds on. */
  summary: string
  /** The concepts it will teach, in order. */
  outline: string[]
  /** Where examples will come from, e.g. "BigQuery MERGE on marketing impressions". */
  examples: string
}

export type LessonRequestMessage =
  | { role: 'user'; content: string }
  | { role: 'assistant'; reply: string; questions: string[]; ready: boolean }

export interface LessonRequestView {
  id: string
  topic_id: string
  level: LessonLevel | null
  brief: string | null
  status: LessonRequestStatus
  lesson_id: string | null
  messages: LessonRequestMessage[]
  plan: LessonPlan | null
}

export interface PatchChange {
  kind: 'changed' | 'added' | 'removed' | 'moved'
  before: Block | null
  after: Block | null
  /** Where in the lesson, e.g. "after \"Change events\"". */
  where: string
  /** For questions: kept = schedule carries on, reset = a new schedule replaces the old, new = first schedule, retired = schedule ends. */
  schedule: 'kept' | 'reset' | 'new' | 'retired' | null
}

export interface LessonPatchView {
  proposal_id: string
  status: ProposalStatus
  change_note: string
  base_version_no: number
  /** True when the lesson has a newer version than the patch was written against. */
  stale: boolean
  changes: PatchChange[]
  decision_note: string | null
}

export interface LessonVersionSummary {
  id: string
  version_no: number
  created_by: LessonAuthor
  change_note: string | null
  created_at: string
  questionCount: number
}

export interface ChatMessageView {
  id: string
  role: ChatRole
  content: string
  /** The passage a note quotes. */
  quote: string | null
  block_id: string | null
  created_at: string
  /** The edit Claude suggested with this reply, if any. */
  patch: LessonPatchView | null
}

/** One note on a lesson, with Claude's replies and any follow-ups. */
export interface ConversationView {
  id: string
  created_at: string
  messages: ChatMessageView[]
}

export interface OptimiseSignals {
  confidentlyWrong: { topic: string; lesson: string; question: string; times: number }[]
  struggling: { topic: string; lesson: string; question: string; lapses: number; difficulty: number }[]
  decaying: { topic: string; mastery: number; reviews_due: number }[]
  contradicted: { topic: string; you_set: TopicStatus; measured: TopicStatus; mastery: number }[]
}

export interface SchedulerView {
  ratedReviews: number
  minReviews: number
  /** FSRS w0–w3: days a memory lasts after a first answer rated Again, Hard, Good, Easy. */
  initialStability: number[]
  defaultInitialStability: number[]
  personal: { id: string; trained_on_attempts: number; created_at: string } | null
}

export interface AiRunSummary {
  id: string
  task: string
  model: string
  outcome: 'ok' | 'invalid' | 'error'
  attempt_count: number
  input_tokens: number | null
  output_tokens: number | null
  latency_ms: number | null
  created_at: string
  /** The last attempt's error or validation problems, when the call did not succeed. */
  error: string | null
}

export interface AiRunDetail extends AiRunSummary {
  prompt_name: string
  request: unknown
  attempts: { raw_output: string | null; stop_reason: string | null; validation_errors: string[] }[]
  result: unknown
}
