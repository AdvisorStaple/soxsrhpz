import { useRef, useState } from 'react'
import type { BatchImportItem, BatchImportRequest } from '../../../shared/types'
import { useI18n } from '../i18n'

function parseLine(line: string): BatchImportItem | null {
  const trimmed = line.trim()
  if (!trimmed) return null

  let parts: string[]
  if (trimmed.includes('----')) {
    parts = trimmed.split('----')
  } else {
    parts = trimmed.split('\t')
  }

  if (parts.length < 4) return null

  const email = parts[0].trim()
  const password = parts[1].trim()
  const clientId = parts[2].trim()
  const refreshToken = parts[3].trim()

  if (!email || !clientId || !refreshToken) return null
  return { email, password, clientId, refreshToken }
}

function parseText(text: string): { items: BatchImportItem[]; lineCount: number } {
  const lines = text.split('\n').filter((l) => l.trim())
  const items: BatchImportItem[] = []
  for (const line of lines) {
    const item = parseLine(line)
    if (item) items.push(item)
  }
  return { items, lineCount: lines.length }
}

export function ImportModal({
  onClose,
  onImport
}: {
  onClose: () => void
  onImport: (req: BatchImportRequest) => Promise<void>
}): React.JSX.Element {
  const { t } = useI18n()
  const [tab, setTab] = useState<'text' | 'file'>('text')
  const [text, setText] = useState('')
  const [importing, setImporting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const { items, lineCount } = parseText(text)

  const handleFile = (file: File): void => {
    const reader = new FileReader()
    reader.onload = (e): void => {
      const content = e.target?.result as string
      setText(content)
    }
    reader.readAsText(file)
  }

  const handleDrop = (e: React.DragEvent): void => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  const doImport = async (mode: 'append' | 'override'): Promise<void> => {
    if (items.length === 0) return
    setImporting(true)
    try {
      await onImport({ items, mode })
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ width: 640 }} onClick={(e) => e.stopPropagation()}>
        <h3>{t('importTitle')}</h3>

        <div style={{ display: 'flex', gap: 0, marginBottom: 16 }}>
          <button
            className={tab === 'text' ? 'primary' : ''}
            style={{ borderRadius: '8px 0 0 8px' }}
            onClick={() => setTab('text')}
          >
            {t('importTextTab')}
          </button>
          <button
            className={tab === 'file' ? 'primary' : ''}
            style={{ borderRadius: '0 8px 8px 0' }}
            onClick={() => setTab('file')}
          >
            {t('importFileTab')}
          </button>
        </div>

        <div className="notice" style={{ marginBottom: 12 }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{t('importFormatHint')}</div>
          <div style={{ fontFamily: 'monospace', fontSize: 12 }}>
            <div>{t('importFormat2')}</div>
          </div>
          <div style={{ marginTop: 4, fontSize: 11 }}>{t('importFieldHint')}</div>
        </div>

        {tab === 'text' ? (
          <div className="field">
            <textarea
              style={{ minHeight: 200, fontFamily: 'monospace', fontSize: 12 }}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('importPlaceholder')}
            />
            <div className="field-help">
              {t('importLineCount', { count: lineCount })} · {items.length}{' '}
              {items.length === 1 ? 'valid account' : 'valid accounts'}
            </div>
          </div>
        ) : (
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => fileRef.current?.click()}
            style={{
              border: '2px dashed var(--border)',
              borderRadius: 12,
              padding: '40px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              color: 'var(--muted)',
              marginBottom: 12
            }}
          >
            <div style={{ fontSize: 14 }}>{t('importFileDrop')}</div>
            <div style={{ fontSize: 11, marginTop: 8 }}>{t('importFileHint')}</div>
            <input
              type="file"
              ref={fileRef}
              accept=".txt,.csv"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleFile(file)
              }}
            />
          </div>
        )}

        {text && (
          <div
            style={{
              background: 'var(--panel-2)',
              borderRadius: 8,
              padding: 10,
              marginBottom: 12,
              maxHeight: 120,
              overflow: 'auto',
              fontSize: 12
            }}
          >
            {items.slice(0, 10).map((item, i) => (
              <div key={i} style={{ color: 'var(--green)', padding: '2px 0' }}>
                {item.email}
              </div>
            ))}
            {items.length > 10 && (
              <div style={{ color: 'var(--muted)' }}>... +{items.length - 10}</div>
            )}
          </div>
        )}

        <div className="modal-actions">
          <button onClick={onClose} disabled={importing}>
            {t('cancel')}
          </button>
          <button onClick={() => doImport('append')} disabled={importing || items.length === 0}>
            {importing ? t('loading') : t('importAppend')}
          </button>
          <button
            className="primary"
            onClick={() => doImport('override')}
            disabled={importing || items.length === 0}
          >
            {importing ? t('loading') : t('importOverride')}
          </button>
        </div>
      </div>
    </div>
  )
}
