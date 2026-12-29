# dsh-archived-purge

**Permanent delete for archived sessions in DeepSeek Harness (DSH).**

English | [中文](#中文说明)

DSH lets you archive a session but has no built-in action to delete it. This plugin adds one red **彻底删除 / Delete permanently** row to the `…` menu of **archived sessions only**. One click removes that session's local log, projection cache, workspace membership, archive record, and search-index rows.

![icon](icon.svg)

## Compatibility

- DSH `^0.4.0-rc.2` (`engines.dsh`), verified on DSH `0.4.0-rc.2` Desktop for Windows.
- The default local JSONL session store under `~/.dsh/sessions` (or `$DSH_HOME/sessions`).
- Optional SQLite session search. When the `sessionSearch` Host service is present, the plugin asks it to reconcile against the store so deleted rows disappear from the index too.

No npm dependencies, no build step, no native code.

## Install

### From the plugin market

Open **插件 → 发现** (the dsh-market / Discover view), search for **dsh-archived-purge**, and click Install once the entry is listed.

### From a GitHub Release tarball

Download `dsh-archived-purge.tgz` from the [latest release](https://github.com/shuaibi448/dsh-archived-purge/releases/latest), then in DSH Desktop open **插件 → 添加插件** and choose the local plugin directory or use the release artifact.

### From this repository

Clone or copy this directory, then add it as a local bundle through DSH's plugin manager. The package root contains `package.json`, `cordis.patch.yml`, the Host half (`index.js`), and the browser half (`client.js`).

## Use

1. Open the sidebar **视图选项** and pick **仅显示已归档** or **全部对话（显示已归档）**.
2. Click `…` on an archived session.
3. Click the red **彻底删除** row.

The row is hidden for ordinary, non-archived sessions.

On success the plugin refreshes the frontend once to drop the client-side session list cache. DSH reconnects to the same Host process; running turns in other sessions stay on the Host and continue. This was exercised on DSH while an in-progress turn kept running across the renderer reload.

When the target cannot be removed safely, the row changes to **删除失败：原因（点此重试）** and stays open for a retry. Nothing has been changed when the active-session guard rejects the request.

## What is removed

For the clicked `session-<uuid>` only:

1. **Active-target guard** — if `ctx.agents.get(id)` or `ctx.sessions.get(id)` is live, the request stops with HTTP 409 before changing anything.
2. **Projection cache** — `ctx.sessionProjectionCache.table.delete(id)` removes the cached conversation projections.
3. **Session log directory** — `<DSH home>/sessions/<project>/<session-id>/` is renamed atomically into `<DSH home>/purge-trash/`, then its `session*.jsonl.zstd` generation files are unlinked and the empty directory is removed. Unknown extra files, if any, stay in the trash directory and are reported in the result's `leftover` field.
4. **Workspace and archive records** — the session is detached from its workspace and removed from the archive set through the live registry, which persists the change.
5. **Search index** — if `ctx.sessionSearch` exists, the plugin runs bounded searches until the provider reports a complete reconciliation; the SQLite provider then drops rows whose backing session no longer exists.
6. **Frontend cache** — the browser half calls `window.location.reload()` after the Host confirms success, so the stale in-memory session list is discarded and the deleted row no longer shows under **未分组 / Ungrouped**.

## What is not touched

- Other sessions and their running tasks.
- Attachments in the shared content-addressed `~/.dsh/attachments` store.
- Fork children or parent sessions of the deleted session. Each session is an independent record; only the clicked id is purged. Its forks keep their own copied history.
- Any non-archived session. The Host validates that the id is in `archivedSessionIds` and refuses otherwise.
- The `~/.dsh` location is not configurable through this release. `$DSH_HOME`, when set, is used instead of `~/.dsh`.

Deletion is permanent. There is no undo and no trash UI; `purge-trash` is only a transient rename target and its known session files are unlinked before the request returns.

## Permissions and privacy

- No outbound network requests, no telemetry, no credentials, no `postinstall` script.
- Only Node built-ins are imported: `node:fs`, `node:path`, `node:os`.
- The Host adds one same-origin, cookie-authenticated route: `POST /dsh-archived-purge/purge` with `{ "sessionId": "session-<uuid>" }`.
- Requests from another `Origin` are rejected; the session id must match the strict UUID form; if the id is not currently archived the request is refused with HTTP 409; an occupied target Agent/Session is refused the same way.
- The browser menu item is registered in DSH's `sidebar.workspaces.session.menu.item` slot and uses only `--dsw-alias-*` theme tokens for its red destructive styling.

## Uninstall

Disable or remove **dsh-archived-purge** in Plugins. Nothing is left in `cordis.patch.yml` beyond the bundle's own row. Already-deleted sessions stay deleted; this plugin never restores data.

## Development

```
package.json          bundle manifest, dsh.client + dsh.bundle entries
cordis.patch.yml      inserts the Host plugin row
index.js              Host ESM plugin: route, guards, purge pipeline, search reconciliation
client.js             Web module: session-row menu item, fetch call, success reload
locale/en.json        plugin manager metadata (English)
locale/zh.json        plugin manager metadata (Chinese)
icon.svg              original 36×36 trash-can artwork
README.md             this document
CHANGELOG.md          release notes
LICENSE               MIT
```

The repository has no build step. Edit `index.js` or `client.js` directly; DSH reloads a linked local bundle when the profile recomposes.

## License

MIT © 2026 shuaibi448

---

## 中文说明

DSH 本身只有「归档」没有「删除会话」。这个插件只给**已归档会话**的 `…` 菜单加一行红色「彻底删除」。

### 用法

1. 侧栏「视图选项」→「仅显示已归档」或「全部对话（显示已归档）」。
2. 在要删的已归档会话行上点「…」。
3. 点「彻底删除」。不弹二次确认，点完即删。

### 删了什么

只处理被点中的 `session-<uuid>`：

- 投影缓存：`ctx.sessionProjectionCache.table.delete(id)`。
- 会话日志：把 `<DSH 数据目录>/sessions/<项目>/<会话 id>/` 原子挪到 `purge-trash/`，删掉里面的 `session*.jsonl.zstd` 文件，再删空目录。未知文件会留在 `purge-trash` 并在响应的 `leftover` 字段标明。
- 工作区成员与归档记录：经 `detachSession` 和 `unarchiveSession` 落盘。
- 搜索索引：存在 `sessionSearch` 服务时，插件会触发它和磁盘对账，SQLite 搜索索引里对应行随之清掉。
- 前端列表缓存：Host 确认成功后浏览器端自动重载一次，丢开旧的内存会话列表。

### 安全边界

- 点一次只删这一个已归档会话，其他会话和其他会话正在运行的任务不碰。
- 目标会话仍有活动的 Agent 或 Session 时会先拒绝（HTTP 409），不动任何文件；等它空闲后再点重试。
- 非归档会话的菜单里不显示这一项，Host 也会二次校验。
- 附件共享对象 `~/.dsh/attachments` 不删；fork 出来的子会话有自己独立的历史，不跟着父会话一起删。
- 删除不可恢复，没有撤销。
- 不联网、不收集遥测、不带任何依赖或安装脚本。

当前版本在 DSH `0.4.0-rc.2` Windows 桌面端验证。删除成功后页面重载仅重连渲染层，Host 进程不重启，本轮正在运行的任务在重载后继续。

### 发布信息

- 仓库：https://github.com/shuaibi448/dsh-archived-purge
- 许可证：MIT
