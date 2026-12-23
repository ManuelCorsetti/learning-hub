import { describe, expect, it } from 'vitest'
import { highlightCode } from '../../frontend/src/components/lesson/highlight'

describe('code highlighting', () => {
  it('marks up Python keywords, strings, comments and function names', () => {
    const html = highlightCode("def lookup(ticket_id):\n    # find it\n    return 'open'", 'python')!
    expect(html).toContain('<span class="hljs-keyword">def</span>')
    expect(html).toContain('<span class="hljs-title function_">lookup</span>')
    expect(html).toContain('<span class="hljs-comment"># find it</span>')
    expect(html).toContain('<span class="hljs-string">&#x27;open&#x27;</span>')
  })

  it('tells JSON keys from string values', () => {
    const html = highlightCode('{"jsonrpc": "2.0", "id": 1}', 'json')!
    expect(html).toContain('<span class="hljs-attr">&quot;jsonrpc&quot;</span>')
    expect(html).toContain('<span class="hljs-string">&quot;2.0&quot;</span>')
    expect(html).toContain('<span class="hljs-number">1</span>')
  })

  it('accepts common aliases and ignores case', () => {
    expect(highlightCode('SELECT 1', 'BigQuery')).toContain('hljs-keyword')
    expect(highlightCode('ls -la', 'shell')).not.toBeNull()
    expect(highlightCode('name: x', 'yml')).toContain('hljs-attr')
  })

  it('leaves text, unknown and missing languages to plain rendering', () => {
    expect(highlightCode('hello', 'text')).toBeNull()
    expect(highlightCode('x', 'cobol')).toBeNull()
    expect(highlightCode('x', '')).toBeNull()
    expect(highlightCode('x', null)).toBeNull()
  })

  it('escapes the code, so it cannot inject markup', () => {
    const html = highlightCode('print("<img src=x onerror=alert(1)>")', 'python')!
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
  })
})
