window.__ModuleLoader__.load({
  id: 'dsh-archived-delete-button',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ENDPOINT = '/dsh-archived-delete-button/purge'
    const ERROR_COLOR = 'var(--dsw-alias-state-error-primary)'
    const HOVER_BG = 'var(--dsw-alias-interactive-bg-hover-danger, rgba(194, 65, 58, 0.12))'

    function TrashIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, style: { flex: 'none' },
      },
      h('path', { d: 'M4 7h16' }),
      h('path', { d: 'M9.5 7V4.8c0-.55.45-1 1-1h3c.55 0 1 .45 1 1V7' }),
      h('path', { d: 'M6.5 7l.9 12.1c.07.9.82 1.6 1.72 1.6h5.76c.9 0 1.65-.7 1.72-1.6L17.5 7' }),
      h('path', { d: 'M10 11v6M14 11v6' }))
    }

    function PurgeItem(props) {
      const { sessionId, useMenuOpenState, useWorkspaces } = props
      const archived = typeof useWorkspaces === 'function'
        ? useWorkspaces(state => state.archivedSessionIds.includes(sessionId))
        : false
      const [, setMenuOpen] = useMenuOpenState()
      const [phase, setPhase] = React.useState('idle')
      const [message, setMessage] = React.useState('')
      const [hover, setHover] = React.useState(false)
      if (!archived) return null

      const busy = phase === 'busy'
      const failed = phase === 'error'
      const label = busy ? '正在删除…'
        : failed ? '删除失败：' + message + '（点此重试）'
          : '彻底删除'

      const onClick = async () => {
        if (busy) return
        setPhase('busy')
        setMessage('')
        try {
          const response = await fetch(ENDPOINT, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId }),
          })
          let payload = null
          try { payload = await response.json() } catch {}
          if (!response.ok || !payload || payload.ok !== true) {
            throw new Error(payload && payload.error ? payload.error : 'HTTP ' + response.status)
          }
          setPhase('done')
          setMenuOpen(false)
          window.location.reload()
        } catch (error) {
          setPhase('error')
          setMessage(error && error.message ? error.message : String(error))
        }
      }

      return h('button', {
        type: 'button',
        role: 'menuitem',
        'data-dsh-archived-delete-button': '',
        disabled: busy,
        title: '永久删除这个已归档会话的本地数据',
        onClick,
        onMouseEnter: () => setHover(true),
        onMouseLeave: () => setHover(false),
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          width: '100%',
          minHeight: '34px',
          boxSizing: 'border-box',
          padding: '6px 8px',
          border: 'none',
          borderRadius: 'var(--dsw-radius-md, 10px)',
          background: hover && !busy ? HOVER_BG : 'transparent',
          color: ERROR_COLOR,
          cursor: busy ? 'not-allowed' : 'pointer',
          opacity: busy ? 0.6 : 1,
          font: 'inherit',
          fontSize: '13px',
          lineHeight: '20px',
          textAlign: 'left',
        },
      },
      h(TrashIcon),
      h('span', {
        style: { flex: '1', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      }, label))
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.workspaces.session.menu.item', () => ctx.slots.register({
          name: 'sidebar.workspaces.session.menu.item',
          id: 'dsh-archived-delete-button.delete',
          order: 700,
        }, PurgeItem))
      },
    }
  },
})
