// Syntax highlighting for code in lessons, questions and answers. Only the languages lessons use are
// loaded; anything else, or a block without a language, is shown as plain text.
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import python from 'highlight.js/lib/languages/python'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

hljs.registerLanguage('bash', bash)
hljs.registerLanguage('javascript', javascript)
hljs.registerLanguage('json', json)
hljs.registerLanguage('python', python)
hljs.registerLanguage('sql', sql)
hljs.registerLanguage('typescript', typescript)
hljs.registerLanguage('xml', xml)
hljs.registerLanguage('yaml', yaml)
// Names Claude and people write that the grammars above do not already answer to.
hljs.registerAliases(['shell', 'sh', 'zsh', 'console', 'terminal'], { languageName: 'bash' })
hljs.registerAliases(['jsonc', 'json5', 'jsonl'], { languageName: 'json' })
hljs.registerAliases(['bigquery', 'postgres', 'postgresql', 'mysql', 'sqlite', 'dbt', 'jinja-sql'], { languageName: 'sql' })

/**
 * The code as highlighted HTML (highlight.js escapes the code itself), or null when the language
 * is missing or not one we load, in which case it is shown as plain text.
 */
export function highlightCode(code: string, language: string | null | undefined): string | null {
  const lang = language?.trim().toLowerCase()
  if (!lang || !hljs.getLanguage(lang)) return null
  return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
}
