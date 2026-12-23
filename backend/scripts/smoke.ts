// Browser smoke test: serves the built UI and the API on a throwaway database, opens the main
// pages in headless Chromium, answers one question (which then folds until due), checks that a
// Mermaid diagram draws, and opens Notes & edits from its button and from a text selection.
// Fails on page errors, console errors and API 5xx responses. AI is switched off in code,
// so no Claude call is made even when a key is configured. Run `npm run build` first.
// SMOKE_BROWSER_CHANNEL=msedge (or chrome) uses an installed browser instead of Playwright's.
// SMOKE_SCREENSHOTS=<folder> saves a screenshot of each page there (CI uploads them on failure).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { chromium, type Locator, type Page } from 'playwright'
import type { Block } from '../../shared/lessons'
import { createApp } from '../src/app'
import { config, ROOT } from '../src/config'
import { get, openDb } from '../src/db/connection'
import { seedIfEmpty } from '../src/db/seed'
import { importSeedArticles } from '../src/services/articles'
import { addMessage, startConversation } from '../src/services/coauthor'
import { USER } from '../src/services/events'
import { createLesson } from '../src/services/lessons'
import { createLink } from '../src/services/links'
import { createTopic, listTopics } from '../src/services/topics'

if (!existsSync(join(config.distDir, 'index.html'))) {
  console.error('No built UI in dist/. Run `npm run build` first.')
  process.exit(1)
}

const dir = mkdtempSync(join(tmpdir(), 'learning-studio-smoke-'))
const db = openDb(join(dir, 'smoke.db'))
seedIfEmpty(db)
importSeedArticles(db)
const topic = listTopics(db).find((t) => t.area_id)!
const article = get<{ id: string }>(db, "SELECT id FROM lessons WHERE origin = 'imported_article'")!
const blocks: Block[] = [
  {
    type: 'concept',
    id: 'roles',
    title: 'Hosts, clients and servers',
    body_markdown:
      'One host runs one client per server.\n\n```mermaid\nflowchart LR\n  H["Host"] --> C["Client 1"]\n  C <-->|"JSON-RPC"| S["Server"]\n```\n\n```python\ndef connect(server):\n    return "ok"\n```',
    callout: null,
  },
  {
    type: 'quiz_mcq',
    id: 'clients',
    question: 'A host connects to three servers. How many clients does it run?',
    options: ['One', 'Three', 'Four', 'Six'],
    correct_index: 1,
    pitfall_note: 'One client per server.',
  },
  { type: 'project_prompt', id: 'project', description: 'Sketch your own setup.', success_criteria: ['Drawn'] },
]
const { lessonId } = createLesson(db, { topicId: topic.id, title: 'Smoke test lesson', origin: 'user', createdBy: 'user', blocks })
for (const [note, reply] of [['Older note about servers', 'Older reply'], ['Newer note about clients', 'Newer reply']]) {
  const conversation = startConversation(db, lessonId)
  addMessage(db, conversation, { role: 'user', content: note, block_id: 'roles' })
  addMessage(db, conversation, { role: 'assistant', content: reply })
}
// A prerequisite chain wide enough that the graph has to zoom out, so fitView padding shows.
const chain = Array.from({ length: 6 }, (_, i) => createTopic(db, USER, { title: `Graph step ${i + 1}`, area_id: topic.area_id }))
chain.slice(1).forEach((t, i) => createLink(db, { from_topic_id: chain[i].id, to_topic_id: t.id, link_type: 'prerequisite_of' }))

const app = new Hono()
app.route('/', createApp(db, { aiAvailable: () => false }))
app.use('/*', serveStatic({ root: join(ROOT, 'dist').replaceAll('\\', '/') }))
app.get('*', (c) => c.html(readFileSync(join(config.distDir, 'index.html'), 'utf8')))
const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 })
await new Promise((resolve) => server.once('listening', resolve))
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

const problems: string[] = []
const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER_CHANNEL || undefined })
const page = await browser.newPage()
page.on('pageerror', (err) => problems.push(`page error: ${err.message}`))
page.on('console', (msg) => msg.type() === 'error' && problems.push(`console error: ${msg.text()}`))
page.on('response', (res) => res.status() >= 500 && problems.push(`HTTP ${res.status()} ${res.url()}`))

const shots = process.env.SMOKE_SCREENSHOTS
if (shots) mkdirSync(shots, { recursive: true })

async function visit(name: string, hash: string, check: (page: Page) => Promise<unknown>) {
  try {
    await page.goto(`${base}/${hash}`)
    await check(page)
    console.log(`ok    ${name}`)
  } catch (err) {
    problems.push(`${name}: ${err instanceof Error ? err.message.split('\n')[0] : err}`)
    console.log(`FAIL  ${name}`)
  }
  if (shots) await page.screenshot({ path: join(shots, `${name.replace(/[^a-z0-9]+/gi, '-')}.png`), fullPage: true })
}

/** Fills a side panel past its height, scrolls to the end and checks Minimise is still at the top. */
async function minimiseStaysInView(p: Page, panel: Locator) {
  await panel.evaluate((el) => {
    el.insertAdjacentHTML('beforeend', '<div class="smoke-spacer" style="height: 3000px; flex: none"></div>')
    el.scrollTop = el.scrollHeight
  })
  const box = (await panel.getByRole('button', { name: 'Minimise' }).boundingBox())!
  const head = (await panel.locator('.panel-head').boundingBox())!
  await panel.evaluate((el) => el.querySelector('.smoke-spacer')!.remove())
  if (box.y < 0 || box.y > 80) throw new Error(`Minimise scrolled out of view (y = ${Math.round(box.y)})`)
  // Flush with the top, so the scrolled content cannot show above it.
  if (Math.abs(head.y) > 1) throw new Error(`the panel head should stick to the top edge, it is at y = ${Math.round(head.y)}`)
}

const heading = (text: string | RegExp) => (p: Page) => p.getByRole('heading', { name: text }).first().waitFor()

await visit('home', '#/', heading(/What do you want to get/))
await visit('area', `#/areas/${topic.area_id}`, (p) => p.getByText(topic.title).first().waitFor())
await page.emulateMedia({ colorScheme: 'dark' })
await visit('area graph, with the OS in dark mode', `#/areas/${topic.area_id}?view=graph`, async (p) => {
  const flow = p.locator('.react-flow')
  await p.locator('.react-flow__node').nth(chain.length).waitFor()
  await p.waitForTimeout(500) // let fitView settle
  const classes = (await flow.getAttribute('class')) ?? ''
  if (!classes.split(/\s+/).includes('light') || classes.split(/\s+/).includes('dark')) {
    throw new Error(`the graph should stay light, its classes are "${classes}"`)
  }
  const canvas = (await flow.boundingBox())!
  for (const node of await p.locator('.react-flow__node').all()) {
    const b = (await node.boundingBox())!
    const margin = Math.min(b.x - canvas.x, b.y - canvas.y, canvas.x + canvas.width - b.x - b.width, canvas.y + canvas.height - b.y - b.height)
    if (margin < 16) throw new Error(`a graph node is ${Math.round(margin)}px from the canvas edge; fitView padding is missing`)
  }
})
await page.emulateMedia({ colorScheme: 'light' })
await visit('topic', `#/topics/${topic.id}`, heading(topic.title))
await visit('imported lesson', `#/lessons/${article.id}`, (p) => p.locator('.block-diagram').first().waitFor())
await visit('lesson with a Mermaid diagram', `#/lessons/${lessonId}`, async (p) => {
  await p.locator('.mermaid-diagram svg').waitFor()
  if (await p.getByText('could not draw').count()) throw new Error('the Mermaid diagram did not draw')
  await p.locator('.mermaid-diagram svg').getByText('JSON-RPC').waitFor()
  await p.locator('.code-block .hljs-keyword', { hasText: 'def' }).waitFor()
  await p.locator('.code-block .hljs-string', { hasText: '"ok"' }).waitFor()
})
await visit('answer a question', `#/lessons/${lessonId}`, async (p) => {
  await p.getByRole('radio', { name: /Three/ }).click()
  await p.getByRole('button', { name: 'Fairly sure' }).click()
  await p.getByText('Correct.').waitFor()
})
await visit('answered question folds until due', `#/lessons/${lessonId}`, async (p) => {
  await p.reload()
  const folded = p.locator('.question.folded', { hasText: 'A host connects' })
  await folded.waitFor()
  if (!/\bright\b/.test((await folded.getAttribute('class')) ?? '')) throw new Error('a folded right answer should show as right')
  await folded.click()
  await p.getByRole('radio', { name: /Three/ }).waitFor()
  await p.getByRole('button', { name: 'Hide' }).click()
  await folded.waitFor()
})
await visit('lesson progress by part', `#/lessons/${lessonId}`, async (p) => {
  await p.locator('.toc button.done', { hasText: 'Hosts, clients and servers' }).waitFor()
  await p.locator('.toc button.next', { hasText: 'Project' }).waitFor()
  await p.locator('.section-number .section-done').waitFor()
  await p.locator('.lesson-progress', { hasText: '1 of 2 parts done' }).waitFor()
  await p.getByRole('button', { name: /Continue with the project/ }).click()
})
await visit('notes & edits, one conversation per note', `#/lessons/${lessonId}`, async (p) => {
  await p.getByRole('button', { name: /Notes & edits/ }).click()
  const conversations = p.locator('.conversation')
  await conversations.nth(1).waitFor()
  // Newest first, and only it is open.
  await conversations.first().getByText('Newer reply').waitFor()
  if (await conversations.nth(1).getByText('Older reply').count()) throw new Error('an older conversation should start folded')
  await conversations.nth(1).locator('.conversation-head').click()
  await conversations.nth(1).getByText('Older reply').waitFor()
  if (await conversations.first().getByText('Newer reply').count()) throw new Error('opening one conversation should fold the other')
  // It minimises to a tab instead of closing, and Minimise stays in view however far the panel scrolls.
  const panel = p.locator('.panel.coauthor')
  if (await panel.getByRole('button', { name: 'Close' }).count()) throw new Error('Notes & edits should minimise, not close')
  await minimiseStaysInView(p, panel)
  await panel.getByRole('button', { name: 'Minimise' }).click()
  await panel.waitFor({ state: 'hidden' })
  await p.locator('.panel-tab', { hasText: 'Notes & edits' }).click()
  await panel.waitFor()
  await p.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  await p.locator('.panel-tab', { hasText: 'Notes & edits' }).waitFor()
})
// The page is told AI is on so the selection buttons show; the server still has it off, so nothing reaches Claude.
await page.route('**/api/home', async (route) => {
  const response = await route.fetch()
  await route.fulfill({ response, json: { ...(await response.json()), aiAvailable: true } })
})
await visit('edit a selected passage', `#/lessons/${lessonId}`, async (p) => {
  await p.reload()
  await p.locator('[data-block-id="roles"] .md p').first().selectText()
  await p.getByRole('button', { name: /Edit this/ }).click()
  await p.locator('.note-form .ask-quote', { hasText: 'One host runs one client per server.' }).waitFor()
  await p.getByRole('button', { name: 'Extend this' }).waitFor()
})
await visit('minimise and restore Ask Claude', `#/lessons/${lessonId}`, async (p) => {
  await p.reload()
  await p.locator('[data-block-id="roles"] .md p').first().selectText()
  await p.getByRole('button', { name: /Ask Claude/ }).click()
  const panel = p.locator('.ask-panel')
  await panel.locator('.ask-quote', { hasText: 'One host runs one client per server.' }).waitFor()
  await panel.locator('textarea').fill('a half-typed question')
  if (await panel.getByRole('button', { name: 'Close' }).count()) throw new Error('Ask Claude should minimise, not close')
  await minimiseStaysInView(p, panel)
  await panel.getByRole('button', { name: 'Minimise' }).click()
  await panel.waitFor({ state: 'hidden' })
  await p.locator('.panel-tab', { hasText: 'Ask Claude' }).click()
  await panel.waitFor()
  if ((await panel.locator('textarea').inputValue()) !== 'a half-typed question') throw new Error('the draft question was lost')
  await p.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  await p.locator('.panel-tab', { hasText: 'Ask Claude' }).waitFor()
})
await page.unroute('**/api/home')
await visit('practice', '#/practice', heading(/Reviews/))
await visit('review', '#/review', (p) => p.locator('h1').first().waitFor())
await visit('goals', '#/goals', (p) => p.locator('h1').first().waitFor())
await visit('settings', '#/settings', (p) => p.locator('h1').first().waitFor())

await browser.close()
server.close()
db.close()
rmSync(dir, { recursive: true, force: true })

if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.map((p) => `- ${p}`).join('\n')}`)
  process.exit(1)
}
console.log('\nSmoke test passed.')
