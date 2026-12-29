import { useEffect, useRef, useState } from 'react'
import ArrowIcon from './ArrowIcon'

const MIN_YEAR = 1000
const MAX_YEAR = 9999

// 달력의 "n년 n월"을 누르면 연도와 월을 골라 한 번에 이동해요.
const MonthPicker = ({ year, month, onPick }) => {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const boxRef = useRef(null)
  const triggerRef = useRef(null)
  const now = new Date()
  const picked = Number(text)
  const valid = /^\d{4}$/.test(text) && picked >= MIN_YEAR

  useEffect(() => {
    if (!open) return
    const closeOutside = (event) => {
      if (!boxRef.current?.contains(event.target)) setOpen(false)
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
  const pick = (nextMonth) => {
    if (!valid) return
    onPick(picked, nextMonth)
    close()
  }
  const step = (amount) => {
    const base = valid ? picked : year
    setText(String(Math.min(MAX_YEAR, Math.max(MIN_YEAR, base + amount))))
  }

  return (
    <div className="month-picker" ref={boxRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) close()
      }}
    >
      <h2 aria-live="polite">
        <button ref={triggerRef} type="button" className="month-picker-toggle" title="연도와 월 선택"
          aria-haspopup="dialog" aria-expanded={open}
          onClick={() => {
            setText(String(year))
            setOpen((prev) => !prev)
          }}>
          <span>{year}년</span> <span>{month}월</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h2>
      {open && (
        <div className="month-picker-panel" role="dialog" aria-label="연도와 월 선택">
          <div className="month-picker-year">
            <button type="button" className="sc-arrow" aria-label="이전 연도" disabled={valid && picked <= MIN_YEAR} onClick={() => step(-1)}><ArrowIcon /></button>
            <label>
              <input inputMode="numeric" maxLength={4} aria-label="연도" aria-invalid={!valid} value={text}
                onFocus={(event) => event.target.select()}
                onChange={(event) => setText(event.target.value.replace(/\D/g, ''))}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) pick(month)
                }} />
              년
            </label>
            <button type="button" className="sc-arrow" aria-label="다음 연도" disabled={valid && picked >= MAX_YEAR} onClick={() => step(1)}><ArrowIcon next /></button>
          </div>
          <div className="month-picker-grid">
            {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
              <button key={value} type="button" disabled={!valid}
                aria-pressed={picked === year && value === month}
                aria-current={picked === now.getFullYear() && value === now.getMonth() + 1 ? 'date' : undefined}
                onClick={() => pick(value)}>
                {value}월
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default MonthPicker
