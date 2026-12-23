// The tab a minimised side panel leaves at the bottom right. Tabs from different panels stack in one dock.
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

function dock(): HTMLElement {
  let el = document.getElementById('panel-dock')
  if (!el) {
    el = document.createElement('div')
    el.id = 'panel-dock'
    el.className = 'panel-dock'
    document.body.appendChild(el)
  }
  return el
}

export function PanelTab({
  label,
  status,
  highlight,
  onOpen,
}: {
  label: string
  /** A spinner, a count or a short note such as "New answer". */
  status?: ReactNode
  highlight?: boolean
  onOpen: () => void
}) {
  return createPortal(
    <button className={`panel-tab ${highlight ? 'highlight' : ''}`} onClick={onOpen} title={`Show ${label}`}>
      <span aria-hidden>‹</span> {label}
      {status}
    </button>,
    dock(),
  )
}
