import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'

// Workspace.css에서 메뉴가 위로 올라가는 너비와 같아요.
const topMenu = '(max-width: 960px)'

// 넓은 화면에서는 왼쪽 메뉴 안에 펼치고, 좁은 화면에서는 버튼 아래에 작은 창으로 띄워요.
const BoardMenu = ({ label, icon: Icon, boards, page, onSelect }) => {
  const [open, setOpen] = useState(false)
  const menuRef = useRef(null)
  const toggleRef = useRef(null)
  const panelRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const query = window.matchMedia(topMenu)
    const nav = toggleRef.current.closest('.workfit-nav')

    // 상단 메뉴는 옆으로 밀리므로 버튼 위치를 따라가고, 화면 밖으로는 나가지 않게 해요.
    const place = () => {
      const { left, bottom } = toggleRef.current.getBoundingClientRect()
      const panel = panelRef.current
      const limit = document.documentElement.clientWidth - panel.offsetWidth - 12
      panel.style.setProperty('--menu-left', Math.max(12, Math.min(left, limit)) + 'px')
      panel.style.setProperty('--menu-top', bottom + 8 + 'px')
    }
    const closeOutside = (event) => {
      if (query.matches && !menuRef.current?.contains(event.target)) setOpen(false)
    }
    const closeOnNarrow = () => {
      if (query.matches) setOpen(false)
    }

    place()
    window.addEventListener('resize', place)
    nav.addEventListener('scroll', place)
    query.addEventListener('change', closeOnNarrow)
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      window.removeEventListener('resize', place)
      nav.removeEventListener('scroll', place)
      query.removeEventListener('change', closeOnNarrow)
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [open])

  const closeTopMenu = () => {
    if (!window.matchMedia(topMenu).matches) return
    setOpen(false)
    toggleRef.current?.focus({ preventScroll: true })
  }

  return (
    <div className="board-menu" ref={menuRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) closeTopMenu()
      }}
    >
      <button
        ref={toggleRef}
        type="button"
        className="board-toggle"
        aria-expanded={open}
        data-current={boards.some((board) => board.id === page)}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Icon className="menu-icon" size={18} aria-hidden="true" />
        {label}
        <ChevronDown className="board-arrow" size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="board-menu-panel" ref={panelRef}>
          {boards.map((board) => (
            <button
              key={board.id}
              type="button"
              className="board-child"
              aria-label={'게시판 하위 메뉴 ' + board.label}
              aria-pressed={page === board.id}
              onClick={() => {
                onSelect(board.id)
                closeTopMenu()
              }}
            >
              {board.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default BoardMenu
