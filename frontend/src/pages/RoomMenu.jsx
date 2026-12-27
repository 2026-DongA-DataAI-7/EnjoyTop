import { useEffect, useRef, useState } from 'react'

// 참여자와 나가기 확인창이 이 안에 있어서, 메뉴를 닫아도 지우지 않고 숨기기만 해요.
const RoomMenu = ({ children }) => {
  const [open, setOpen] = useState(false)
  const menuRef = useRef(null)
  const triggerRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const closeOutside = (event) => {
      if (!menuRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [open])

  const close = () => {
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }

  return (
    <div className="room-menu" ref={menuRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) close()
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="room-menu-toggle"
        aria-label="채팅방 메뉴"
        aria-controls="room-menu-panel"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      <div
        className="room-menu-panel"
        id="room-menu-panel"
        data-open={open}
        onClickCapture={(event) => {
          // 확인창 안의 버튼은 제외하고, 메뉴 항목을 고르면 닫아요.
          if (event.target.closest('button') && !event.target.closest('dialog')) close()
        }}
      >
        {children}
      </div>
    </div>
  )
}

export default RoomMenu
