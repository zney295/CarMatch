import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { readBook } from '../src/catalog.ts'
import { verify } from '../src/generator.ts'

const revision = (data) => createHash('sha256').update(data).digest('hex')
const maxBytes = 5 * 1024 * 1024

// Only the development server on the designer's own machine can write the campaign.
function local(req) {
  return (
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '') &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
  )
}

export function levelFiles(publicDir) {
  return async (req, res, next) => {
    const path = req.url?.split('?')[0]
    const draft = path === '/data/draft.json'
    if (!draft && path !== '/data/levels.json') return next()
    const folder = draft ? join(publicDir, '..', 'data') : join(publicDir, 'data')
    const file = join(folder, draft ? 'draft.json' : 'levels.json')
    if (draft && req.method !== 'PUT') return res.writeHead(404).end()
    if (req.method === 'GET' && local(req)) {
      try {
        const data = readFileSync(file)
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Levels-Revision': revision(data),
        })
        return res.end(data)
      } catch (error) {
        return next(error)
      }
    }
    if (req.method !== 'PUT') return next()
    function reply(code, message) {
      res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(message)
    }
    const origin = (req.socket.encrypted ? 'https://' : 'http://') + req.headers.host
    if (!local(req) || req.headers.origin !== origin)
      return reply(403, 'Chỉ cho phép lưu từ editor trên máy phát triển.')
    if (req.headers['content-type']?.split(';')[0] !== 'application/json')
      return reply(415, 'Cần dữ liệu JSON.')
    const expected = req.headers['x-levels-revision']
    if (!draft && !expected) return reply(428, 'Thiếu phiên bản bộ màn. Hãy tải lại trang.')

    let data
    try {
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > maxBytes) return reply(413, 'Bộ màn vượt quá 5 MB.')
        chunks.push(chunk)
      }
      const input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      const levels = readBook(input, draft)
      if (!levels.length) return reply(422, 'Bộ màn trống.')
      if (!draft)
        for (const [i, level] of levels.entries()) {
          if ((input[i].library && !level.library) || verify(level) !== 'solved')
            return reply(422, level.id + ' · Chưa xác minh được lời giải hoặc bộ biến thể.')
        }
      data = JSON.stringify(levels, null, 2) + '\n'
    } catch (error) {
      return reply(400, error instanceof SyntaxError ? 'JSON không hợp lệ.' : String(error))
    }

    const temp = join(folder, '.levels-' + randomUUID() + '.tmp')
    try {
      if (draft) mkdirSync(folder, { recursive: true })
      // Keep the version check and atomic replacement together, without yielding to a second save.
      if (!draft && revision(readFileSync(file)) !== expected)
        return reply(409, 'Bộ màn đã thay đổi ở nơi khác. Hãy xuất bản nháp để sao lưu rồi tải lại trang.')
      writeFileSync(temp, data, { flag: 'wx' })
      renameSync(temp, file)
    } catch {
      rmSync(temp, { force: true })
      return reply(
        500,
        'Không ghi được ' +
          (draft ? 'data/draft.json' : 'public/data/levels.json') +
          '. Hãy kiểm tra quyền ghi tệp.',
      )
    }
    res.setHeader('X-Levels-Revision', revision(data))
    reply(200, 'Đã lưu bộ màn.')
  }
}
