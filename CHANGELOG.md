# Changelog — dsh-archived-delete-button

## 1.0.0 — 2026-12-30

- First public release.
- Adds a destructive `彻底删除` row to the menu of archived sessions in the DSH sidebar.
- Purges the session log, projection cache, workspace membership, archive record, and SQLite search index rows.
- Refreshes the frontend after a successful delete so the old client-side session list cache is dropped.
- Refuses deletion when the target session still has an active Agent or Session attached.
