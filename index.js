import { promises as fsp } from 'node:fs'
import path from 'node:path'
import os from 'node:os'

export const name = 'dsh-archived-delete-button'
export const inject = ['webServer', 'workspaceRegistry', 'sessionProjectionCache', 'sessions', 'agents']

const ROUTE = '/dsh-archived-delete-button/purge'
const ID_RE = /^session-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SESSION_FILE_RE = /^session(?:\.v\d+)?\.jsonl\.zstd$/

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

function send(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  })
  res.end(body)
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 8192) throw httpError(413, '请求体过大')
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  try {
    return text ? JSON.parse(text) : {}
  } catch {
    throw httpError(400, 'JSON 格式错误')
  }
}

function dshHome() {
  return process.env.DSH_HOME ? path.resolve(process.env.DSH_HOME) : path.join(os.homedir(), '.dsh')
}

async function findSessionDir(sessionsRoot, sessionId) {
  let projects
  try {
    projects = await fsp.readdir(sessionsRoot, { withFileTypes: true })
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
  const matches = []
  for (const project of projects) {
    if (!project.isDirectory()) continue
    const candidate = path.join(sessionsRoot, project.name, sessionId)
    try {
      if ((await fsp.lstat(candidate)).isDirectory()) matches.push(candidate)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  if (matches.length > 1) throw httpError(409, '找到多个同名会话目录，已中止')
  return matches[0] ?? null
}

async function purgeArchived(ctx, sessionId) {
  const registry = ctx.workspaceRegistry
  if (!registry.archivedSessionIds.includes(sessionId)) {
    throw httpError(409, '这个会话不在已归档列表里')
  }
  if (ctx.agents.get(sessionId) || ctx.sessions.get(sessionId)) {
    throw httpError(409, '这个会话仍被活动进程占用，已中止')
  }

  const table = ctx.sessionProjectionCache?.table
  if (!table || typeof table.delete !== 'function') {
    throw httpError(500, '投影缓存服务不可用，已中止')
  }

  const home = dshHome()
  const sessionsRoot = path.join(home, 'sessions')
  const sessionDir = await findSessionDir(sessionsRoot, sessionId)
  const owners = registry.list().filter(workspace => workspace.sessionIds.includes(sessionId))

  // The projection cache carries conversation content too; drop it durably first.
  await table.delete(sessionId)

  let trashDir = null
  if (sessionDir !== null) {
    const trashRoot = path.join(home, 'purge-trash')
    await fsp.mkdir(trashRoot, { recursive: true })
    trashDir = path.join(trashRoot, `${sessionId}-${Date.now()}`)
    await fsp.rename(sessionDir, trashDir)
  }

  try {
    for (const workspace of owners) {
      const entity = registry.get(workspace.id)
      if (entity && typeof entity.detachSession === 'function') await entity.detachSession(sessionId)
    }
    await registry.unarchiveSession(sessionId)
  } catch (error) {
    if (trashDir !== null && sessionDir !== null) {
      try { await fsp.rename(trashDir, sessionDir) } catch {}
    }
    throw error
  }

  const deletedFiles = []
  let leftover = null
  if (trashDir !== null) {
    const entries = await fsp.readdir(trashDir, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.isFile() && SESSION_FILE_RE.test(entry.name)) {
        await fsp.unlink(path.join(trashDir, entry.name))
        deletedFiles.push(entry.name)
      } else {
        leftover = trashDir
      }
    }
    if (leftover === null) await fsp.rmdir(trashDir)
  }

  let indexReconciled = false
  try {
    indexReconciled = await reconcileSearchIndex(ctx)
  } catch {}

  return { ok: true, sessionId, deletedFiles, leftover, indexReconciled }
}

async function reconcileSearchIndex(ctx) {
  const search = ctx.get('sessionSearch')
  if (!search || typeof search.search !== 'function') return false
  for (let attempt = 0; attempt < 20; attempt++) {
    const result = await search.search({
      query: 'dsh-archived-delete-button-reconcile-7f3c9a',
      scope: { kind: 'global' },
      limit: 1,
    })
    if (result?.complete === true) return true
    await new Promise(resolve => setTimeout(resolve, 300))
  }
  return false
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE,
    handler: async (req, res) => {
      try {
        if (req.method !== 'POST') {
          res.setHeader('allow', 'POST')
          send(res, 405, { ok: false, error: '只接受 POST' })
          return
        }
        const origin = req.headers.origin
        if (origin !== undefined && origin !== ctx.webServer.getOrigin()) {
          send(res, 403, { ok: false, error: '来源不匹配' })
          return
        }
        const body = await readJsonBody(req)
        const sessionId = body?.sessionId
        if (typeof sessionId !== 'string' || !ID_RE.test(sessionId)) {
          send(res, 400, { ok: false, error: 'SessionId 格式错误' })
          return
        }
        const result = await purgeArchived(ctx, sessionId)
        send(res, 200, result)
      } catch (error) {
        send(res, error?.status ?? 500, { ok: false, error: error?.message ?? String(error) })
      }
    },
  }))
}
