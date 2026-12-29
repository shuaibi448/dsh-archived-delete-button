# dsh-archived-delete-button

**归档会话一键删除 · 给 DSH 已归档会话的「…」菜单加一行红色「彻底删除」。**

DSH 原生只有「归档」，会话归档后仍占着本地日志、缓存和索引。这个插件只做一件事：在**已归档会话**的菜单里放一个红色「彻底删除」，点一下就把这一条会话真正从本机清掉。

安装后，DSH 插件管理里显示的中文名是 **归档会话一键删除**，包名和仓库名是 `dsh-archived-delete-button`。

## 兼容性

- DSH `^0.4.0-rc.2`，已在 DSH `0.4.0-rc.2` Windows 桌面端安装并加载验证。
- 默认本地 JSONL 会话存储：`~/.dsh/sessions`（设置了 `DSH_HOME` 时用 `$DSH_HOME/sessions`）。
- 检测到 `sessionSearch` 服务时，会顺带让搜索索引和磁盘对账。
- 纯 ESM，零 npm 依赖，零构建步骤，无原生模块，无安装脚本。

## 安装

- **插件市场**：在 dsh-market / DSH 的「插件 → 发现」里搜 `dsh-archived-delete-button`，点安装。
- **Release 压缩包**：下载 [dsh-archived-delete-button.tgz](https://github.com/shuaibi448/dsh-archived-delete-button/releases/latest/download/dsh-archived-delete-button.tgz)，从本地目录添加到 DSH。
- **源码**：仓库根目录就是完整插件包，`package.json`、`cordis.patch.yml`、`index.js`、`client.js` 都在根目录。

## 用法

1. 侧栏「视图选项」→ 选「仅显示已归档」或「全部对话（显示已归档）」。
2. 在目标已归档会话那一行点「…」。
3. 点红色「彻底删除」。

普通未归档会话的菜单里不会出现这一项。

成功删除后前端会自动重载一次列表，旧的内存会话缓存随之丢弃，被删会话不会掉进「未分组」。重载只发生在浏览器渲染层，Host 进程不重启；正在运行的会话任务留在 Host 继续执行。本机验证时，正在跑的这一轮在页面重载后仍正常继续。

目标被占用或接口拒绝时，菜单项会变成「删除失败：原因（点此重试）」，菜单保持打开，可以直接重试。

## 点一下删了什么

只处理被点中的那个 `session-<uuid>`：

1. **活性检查**：目标还有活动 Agent 或 Session 时直接 HTTP 409 返回，**不修改任何数据**。
2. **投影缓存**：调用 `ctx.sessionProjectionCache.table.delete(id)` 删除该会话的投影缓存。
3. **会话日志**：把 `<DSH 数据目录>/sessions/<项目>/<会话 id>/` 原子移动到 `purge-trash/`，删掉里面的 `session*.jsonl.zstd` 文件，再移除空目录。遇到未知文件会留在回收目录，并在接口返回的 `leftover` 字段中标明。
4. **工作区与归档登记**：经 `detachSession` 和 `unarchiveSession` 从工作区成员和归档集合移除，并持久化到 `workspace.json`。
5. **SQLite 搜索索引**：存在 `sessionSearch` 服务时，触发其与持久化存储对账，搜索索引里对应该会话的行一并清掉。
6. **前端列表缓存**：Host 确认全部成功后，浏览器端重载一次前端，丢掉旧会话列表缓存。

## 会不会影响别的会话

不会。删除接口只认被点中的那一个归档会话 id：

- 不遍历、不批量删除其他会话。
- 不停止、不取消、不重启任何其他会话的 Agent 或回合。
- 目标自身有活动 Agent 或 Session 时拒绝删除，不动文件。
- 成功后只重载前端页面并重连同一个 Host 进程；其他会话仍在 Host 中继续运行。
- Host 新增的路由只有 `POST /dsh-archived-delete-button/purge`，仅接受严格 `session-<uuid>`，必须是当前已归档的 id，跨站 `Origin` 被拒绝，沿用 DSH 自身的 Cookie 鉴权。

## 哪些不删

- 其他会话及其运行中的任务。
- `~/.dsh/attachments` 共享附件对象（内容寻址的公共存储）。
- 被删会话的父会话、fork 出来的子会话或子代理会话：每条会话独立保留，只删被点中的这一条。
- 非归档会话：前端不显示该项，Host 也会校验 `archivedSessionIds` 并拒绝。

删除不可恢复，没有撤销入口；`purge-trash` 只是请求过程中的临时中转，已知会话文件在接口返回前已 unlink。

## 权限与隐私

- 不联网、不收集遥测、不读取或上传凭据。
- Host 只导入 Node 内置模块：`node:fs`、`node:path`、`node:os`。
- 浏览器菜单项注册在 `sidebar.workspaces.session.menu.item`，只用 `--dsw-alias-*` 主题变量着色。
- 设置 `$DSH_HOME` 时跟随它，否则使用 `~/.dsh`。

## 卸载

在 DSH 的插件管理里停用或移除 `dsh-archived-delete-button` 即可，没有残留配置。已经删掉的会话不会恢复，本插件也不做恢复。

## 文件结构

```
package.json          插件清单：dsh.bundle + dsh.client + engines.dsh
cordis.patch.yml      Host 插件行
index.js              Host 端：删除路由、安全校验、清理流程、索引对账
client.js             Web 端：已归档会话菜单项、调用接口、成功后重载列表
locale/zh.json        中文显示名与介绍
locale/en.json        English display metadata
icon.svg              自绘 36×36 垃圾桶图标
README.md             本说明
CHANGELOG.md          版本记录
LICENSE               MIT
```

## English

**English title:** Archived session delete button.

DSH lets you archive sessions but has no built-in delete. This plugin adds one red **Delete permanently** row to the `…` menu of archived sessions only. One click removes that session's local JSONL log, projection cache, workspace membership, archive record, and SQLite search-index rows, then reloads the frontend list cache.

Only the clicked archived session id is handled. An active target Agent/Session is refused with HTTP 409 before any change. Other sessions and their running tasks are untouched; the renderer reload reconnects to the same Host process.

Requires DSH `^0.4.0-rc.2`. No npm dependencies, no build step, no outbound network calls, no telemetry. MIT licensed.

## License

MIT © 2026 shuaibi448
