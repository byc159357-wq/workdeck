import type { Db } from './db'
import type { FileRow } from './file-reference.service'

export interface LibraryFile extends FileRow {
  projects: string[]
}

export interface LibraryQuery {
  type?: string
  query?: string
  sort?: 'mtime' | 'name' | 'size'
  order?: 'desc' | 'asc'
  limit?: number
}

/** Unified local file library queries (type filter / LIKE search / sorting). */
export class LibraryService {
  constructor(private db: Db) {}

  list(q: LibraryQuery = {}): LibraryFile[] {
    const where: string[] = []
    const params: unknown[] = []

    if (q.type && q.type !== 'all') {
      where.push(`f.type = ?`)
      params.push(q.type)
    }
    if (q.query) {
      where.push(`(f.name LIKE ? OR f.path LIKE ?)`)
      params.push(`%${q.query}%`, `%${q.query}%`)
    }

    const sortCol = q.sort === 'name' ? 'f.name' : q.sort === 'size' ? 'f.size' : 'f.mtime'
    const order = q.order === 'asc' ? 'ASC' : 'DESC'
    const limit = Math.min(q.limit ?? 500, 2000)

    const sql = `
      SELECT f.*, (
        SELECT group_concat(p.name, ' | ')
        FROM project_files pf JOIN projects p ON p.id = pf.project_id
        WHERE pf.file_id = f.id
      ) AS _projects
      FROM files f
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY ${sortCol} ${order}
      LIMIT ${limit}
    `

    return (this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>).map((r) => {
      const { _projects, ...rest } = r
      return {
        ...(rest as unknown as FileRow),
        projects: (_projects as string | null) ? String(_projects).split(' | ') : []
      }
    })
  }

  count(): number {
    return (this.db.prepare(`SELECT count(*) AS c FROM files`).get() as { c: number }).c
  }
}
