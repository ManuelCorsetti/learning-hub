// Browser smoke test: serves the built UI and the API on a throwaway database, opens the main
// pages in headless Chromium, answers one question and checks that a Mermaid diagram draws.
// Fails on page errors, console errors and API 5xx responses. AI is switched off in code,
// so no Claude call is made even when a key is configured. Run `npm run build` first.
// SMOKE_BROWSER_CHANNEL=msedge (or chrome) uses an installed browser instead of Playwright's.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { chromium, type Page } from 'playwright'
import type { Block } from '../../shared/lessons'
import { createApp } from '../src/app'
import { config, ROOT } from '../src/config'
import { get, openDb } from '../src/db/connection'
import { seedIfEmpty } from '../src/db/seed'
import { importSeedArticles } from '../src/services/articles'
import { createLesson } from '../src/services/lessons'
import { listTopics } from '../src/services/topics'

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
    body_markdown: 'One host runs one client per server.\n\n```mermaid\nflowchart LR\n  H["Host"] --> C["Client 1"]\n  C <-->|"JSON-RPC"| S["Server"]\n```',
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

async function visit(name: string, hash: string, check: (page: Page) => Promise<unknown>) {
  try {
    await page.goto(`${base}/${hash}`)
    await check(page)
    console.log(`ok    ${name}`)
  } catch (err) {
    problems.push(`${name}: ${err instanceof Error ? err.message.split('\n')[0] : err}`)
    console.log(`FAIL  ${name}`)
  }
}

const heading = (text: string | RegExp) => (p: Page) => p.getByRole('heading', { name: text }).first().waitFor()

await visit('home', '#/', heading(/What do you want to get/))
await visit('area', `#/areas/${topic.area_id}`, (p) => p.getByText(topic.title).first().waitFor())
await visit('topic', `#/topics/${topic.id}`, heading(topic.title))
await visit('imported lesson', `#/lessons/${article.id}`, (p) => p.locator('.block-diagram').first().waitFor())
await visit('lesson with a Mermaid diagram', `#/lessons/${lessonId}`, async (p) => {
  await p.locator('.mermaid-diagram svg').waitFor()
  if (await p.getByText('could not draw').count()) throw new Error('the Mermaid diagram did not draw')
  await p.locator('.mermaid-diagram svg').getByText('JSON-RPC').waitFor()
})
await visit('answer a question', `#/lessons/${lessonId}`, async (p) => {
  await p.getByRole('radio', { name: /Three/ }).click()
  await p.getByRole('button', { name: 'Fairly sure' }).click()
  await p.getByText('Correct.').waitFor()
})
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
