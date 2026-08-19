import { useEffect, useRef, useState } from 'react'
import { SquaresFour, List, MagnifyingGlass } from '@phosphor-icons/react'
import { useAppStore } from '../store'
import { EmptyState } from '../components/ui'
import { typeLabel } from '../lib/labels'

const TYPE_FILTERS: Array<[string, string]> = [
  ['all', '全部'],
  ['image', '图片'],
  ['design', '设计'],
  ['document', '文档'],
  ['video', '视频'],
  ['markdown', 'Markdown'],
  ['archive', '压缩包'],
  ['screenshot', '截图'],
  ['ai', 'AI'],
  ['audio', '音频'],
  ['other', '其他']
] as const

export function LibraryPage() {
  const libraryFiles = useAppStore((s) => s.libraryFiles)
  const filter = useAppStore((s) => s.libraryFilter)
  const setFilter = useAppStore((s) => s.setLibraryFilter)
  const loadLibrary = useAppStore((s) => s.loadLibrary)
  const [searchText, setSearchText] = useState('')

  useEffect(() => {
    void loadLibrary()
  }, [loadLibrary])

  // debounce search input → filter
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onSearch = (v: string) => {
    setSearchText(v)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setFilter({ query: v }), 300)
  }

  return (
    <main className="workspace">
      <h1>文件库</h1>
      <div className="sub">本地文件索引（Phase 3）· {libraryFiles.length} 个已索引文件</div>

      <div className="card">
        <div className="card-head">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1 }}>
            <div className="palette-input-wrap" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: '0.375rem 0.625rem', flex: 1, maxWidth: 320 }}>
              <MagnifyingGlass size={14} />
              <input
                className="palette-input"
                placeholder="按文件名 / 路径搜索…"
                value={searchText}
                onChange={(e) => onSearch(e.target.value)}
              />
            </div>
            <select
              className="input"
              style={{ width: 130, height: 34 }}
              value={filter.sort}
              onChange={(e) => setFilter({ sort: e.target.value as never })}
            >
              <option value="mtime">按修改时间</option>
              <option value="name">按名称</option>
              <option value="size">按大小</option>
            </select>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
              <button
                className={`icon-btn ${filter.view === 'grid' ? 'active' : ''}`}
                title="网格视图"
                style={filter.view === 'grid' ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : {}}
                onClick={() => setFilter({ view: 'grid' })}
              >
                <SquaresFour size={16} />
              </button>
              <button
                className={`icon-btn ${filter.view === 'list' ? 'active' : ''}`}
                title="列表视图"
                style={filter.view === 'list' ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : {}}
                onClick={() => setFilter({ view: 'list' })}
              >
                <List size={16} />
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 'var(--space-4)' }}>
          {TYPE_FILTERS.map(([id, label]) => (
            <button
              key={id}
              className={`tab ${filter.type === id ? 'active' : ''}`}
              style={{ borderBottom: 'none', borderRadius: 'var(--radius-pill)', padding: '0.25rem 0.75rem', fontSize: 'var(--fs-caption)' }}
              onClick={() => setFilter({ type: id })}
            >
              {label}
            </button>
          ))}
        </div>

        {libraryFiles.length === 0 ? (
          <EmptyState
            icon={<MagnifyingGlass size={40} weight="thin" />}
            title="没有匹配的文件"
            hint="去设置里添加监控目录，或调整过滤条件"
          />
        ) : filter.view === 'grid' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(7rem, 1fr))', gap: 'var(--space-4)' }}>
            {libraryFiles.map((f) => (
              <LibraryGridItem key={f.id} fileId={f.id} />
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {libraryFiles.map((f) => (
              <LibraryListRow key={f.id} fileId={f.id} />
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

function LibraryGridItem({ fileId }: { fileId: string }) {
  const files = useAppStore((s) => s.libraryFiles)
  const f = files.find((x) => x.id === fileId)
  const [thumb, setThumb] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void window.workdeck.file.thumbnail(fileId, 128).then((t: string | null) => alive && setThumb(t))
    return () => {
      alive = false
    }
  }, [fileId])
  if (!f) return null
  const isMissing = f.status === 'missing'
  const handleOpen = () => {
    if (isMissing) return
    void window.workdeck.file.open(f.id).catch(() => undefined)
  }
  return (
    <div
      className="card"
      style={{
        padding: 8,
        margin: 0,
        cursor: isMissing ? 'not-allowed' : 'pointer',
        opacity: isMissing ? 0.55 : 1
      }}
      onClick={handleOpen}
      title={isMissing ? '文件已缺失，无法打开' : '点击打开（系统默认程序）'}
    >
      <div
        style={{
          height: 'var(--thumb)',
          borderRadius: 'var(--radius-sm)',
          background: 'var(--surface-2)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          marginBottom: 6
        }}
      >
        {thumb ? (
          <img src={thumb} alt={f.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <span style={{ fontSize: 10, color: 'var(--text-3)' }}>{f.ext.toUpperCase().slice(0, 3) || 'FILE'}</span>
        )}
      </div>
      <div className="file-name" style={{ fontSize: 'var(--fs-caption)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {f.name}
      </div>
      <div className="file-meta" style={{ fontSize: 'var(--fs-micro)' }}>
        {typeLabel(f.type)} · {f.status === 'missing' ? '缺失' : formatSize(f.size)}
      </div>
    </div>
  )
}

function LibraryListRow({ fileId }: { fileId: string }) {
  const files = useAppStore((s) => s.libraryFiles)
  const openDetail = useAppStore((s) => s.openDetail)
  const f = files.find((x) => x.id === fileId)
  if (!f) return null
  const isMissing = f.status === 'missing'
  return (
    <div
      className={`file-row ${isMissing ? 'missing' : ''}`}
      onClick={() => openDetail({ kind: 'file', id: f.id })}
      style={{ cursor: 'pointer' }}
      title="点击查看详情"
    >
      <span className="file-icon">{f.ext.toUpperCase().slice(0, 3) || 'FILE'}</span>
      <span className="file-main">
        <div className="file-name">{f.name}</div>
        <div className="file-meta">
          {f.path} · {f.projects.length > 0 ? f.projects.join(' / ') : '未关联项目'}
        </div>
      </span>
      <span className={`badge ${f.status === 'missing' ? 'badge-missing' : 'badge-neutral'}`}>
        {f.status === 'missing' ? '缺失' : typeLabel(f.type)}
      </span>
      <span className="file-meta" style={{ minWidth: 70, textAlign: 'right' }}>
        {formatSize(f.size)}
      </span>
    </div>
  )
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
}
