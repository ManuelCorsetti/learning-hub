// A ```mermaid block drawn as a diagram. Mermaid loads only when a page has one. Strict mode
// sanitises the SVG and turns off scripts and click handlers. Text that does not parse shows as code.
import { useEffect, useId, useState } from 'react'
import type { Mermaid } from 'mermaid'

let loading: Promise<Mermaid> | null = null
const loadMermaid = () =>
  (loading ??= import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      // SVG text labels: HTML labels pick up the lesson's paragraph styles and get clipped.
      htmlLabels: false,
      theme: 'base',
      fontFamily: "'DM Sans', system-ui, sans-serif",
      themeVariables: {
        primaryColor: '#f0ebe2',
        primaryTextColor: '#1c2523',
        primaryBorderColor: '#25463d',
        secondaryColor: '#e9eef0',
        tertiaryColor: '#fbfaf7',
        lineColor: '#6f7771',
        clusterBkg: '#fbfaf7',
        clusterBorder: '#9a9d96',
        edgeLabelBackground: '#ffffff',
        fontSize: '14px',
      },
    })
    return mermaid
  }))

export function MermaidDiagram({ source }: { source: string }) {
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const [svg, setSvg] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    setSvg(null)
    setFailed(false)
    loadMermaid()
      .then(async (mermaid) => {
        await mermaid.parse(source)
        return mermaid.render(id, source)
      })
      .then((result) => live && setSvg(result.svg))
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [id, source])

  if (failed) {
    return (
      <pre className="code-block">
        <span className="lang">mermaid · could not draw</span>
        <code>{source}</code>
      </pre>
    )
  }
  if (!svg) return <div className="mermaid-diagram loading">Drawing diagram…</div>
  return <figure className="mermaid-diagram" role="img" dangerouslySetInnerHTML={{ __html: svg }} />
}
