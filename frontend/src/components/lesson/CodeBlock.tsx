import { useMemo } from 'react'
import { highlightCode } from './highlight'

/** A code block with syntax highlighting for known languages, and the language name in the corner. */
export function CodeBlock({ code, language, label = language }: { code: string; language?: string | null; label?: string | null }) {
  const html = useMemo(() => highlightCode(code, language), [code, language])
  return (
    <pre className="code-block">
      {label && <span className="lang">{label}</span>}
      {html === null ? <code>{code}</code> : <code className="hljs" dangerouslySetInnerHTML={{ __html: html }} />}
    </pre>
  )
}
