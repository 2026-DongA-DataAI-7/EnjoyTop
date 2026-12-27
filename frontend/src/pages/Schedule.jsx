import { holidays } from '../data/holidays'
import { notify, confirmAction } from '../data/feedback'
import { useEffect, useRef, useState } from 'react'
import { readSchedule, saveSchedule, scheduleKey } from '../api/scheduleApi'
import MonthPicker from './MonthPicker'
import '../styles/Schedule.css'

const dateKey = (date) => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0'),
].join('-')
const weekdays = ['일', '월', '화', '수', '목', '금', '토']
const categories = ['업무', '회의', '마감', '개인']

const Schedule = ({ user, initialDate }) => {
  const [selected, setSelected] = useState(() => initialDate || dateKey(new Date()))
  const [items, setItems] = useState([])
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(null)
  const [warning, setWarning] = useState('')
  const dialog = useRef(null)
  const today = dateKey(new Date())
  const [year, month, day] = selected.split('-').map(Number)
  const offset = new Date(year, month - 1, 1).getDay()
  const days = new Date(year, month, 0).getDate()
  const cells = Math.ceil((offset + days) / 7) * 7

  useEffect(() => {
    const refresh = () => {
      try {
        setItems(readSchedule(user))
        setError('')
      } catch {
        setError('저장된 일정을 읽을 수 없어요. 브라우저의 저장 설정을 확인해 주세요.')
      }
    }
    refresh()
    const sync = (event) => {
      if (!event.key || event.key === scheduleKey(user)) refresh()
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [user])

  const byDay = new Map()
  const monthly = items.filter((item) => item.date.slice(0, 7) === selected.slice(0, 7))
  monthly.sort((a, b) => a.time.localeCompare(b.time))
  for (const item of monthly) {
    if (!byDay.has(item.date)) byDay.set(item.date, [])
    byDay.get(item.date).push(item)
  }
  const agenda = byDay.get(selected) ?? []
  // 옮겨 간 달에 같은 날짜가 없으면 그 달의 마지막 날을 골라요.
  const goTo = (nextYear, nextMonth) => {
    const last = new Date(nextYear, nextMonth, 0).getDate()
    setSelected(dateKey(new Date(nextYear, nextMonth - 1, Math.min(day, last))))
  }
  const open = (item) => {
    setWarning('')
    setDraft(item ?? { title: '', date: selected, time: '', category: '업무', memo: '' })
    dialog.current.showModal()
  }
  const change = (e) => setDraft({ ...draft, [e.target.name]: e.target.value })
  const save = async (remove) => {
    if (remove && !await confirmAction(draft.title + ' 일정을 삭제할까요?', '일정 삭제')) return
    try {
      setItems(saveSchedule(user, draft, remove))
      if (!remove) setSelected(draft.date)
      dialog.current.close()
      notify(remove ? '일정을 삭제했어요.' : '일정을 저장했어요.')
    } catch (err) {
      setWarning(err instanceof DOMException ? '저장 공간과 브라우저 설정을 확인해 주세요.' : err.message)
    }
  }

  return (
    <section className="schedule" aria-label="일정 관리">
      <div className="sc-wrap">
        <header className="sc-bar">
          <h1>일정 관리</h1>
          <button className="sc-primary" disabled={!!error} onClick={() => open()}>＋ 일정 추가</button>
        </header>
        {error && <p role="alert">{error}</p>}
        <div className="sc-layout">
          <section className="sc-card">
            <div className="sc-bar sc-month">
              <button aria-label="이전 달" disabled={year === 1000 && month === 1} onClick={() => goTo(year, month - 1)}>‹</button>
              <MonthPicker year={year} month={month} onPick={goTo} />
              <button aria-label="다음 달" disabled={year === 9999 && month === 12} onClick={() => goTo(year, month + 1)}>›</button>
              <button onClick={() => setSelected(today)}>오늘</button>
            </div>
            <div className="sc-grid">
              {weekdays.map((name) => <strong key={name}>{name}</strong>)}
              {Array.from({ length: cells }, (_, index) => {
                const number = index - offset + 1
                if (number < 1 || number > days) return <div key={index} />
                const key = dateKey(new Date(year, month - 1, number))
                const holiday = holidays[key]
                const label = holiday && year >= 2028 ? holiday + ' (예상)' : holiday
                const events = byDay.get(key) ?? []
                return (
                  <button key={index} className="sc-day" aria-pressed={key === selected}
                    aria-current={key === today ? 'date' : undefined}
                    data-holiday={holiday} title={label}
                    aria-label={key + (holiday ? ' ' + label : '') + ' 일정 ' + events.length + '건'} onClick={() => setSelected(key)}>
                    <span>{number}</span>
                    {holiday && <b className="sc-holiday">{holiday.split('(')[0]}</b>}
                    {events.slice(0, 2).map((item) => (
                      <small key={item.id} data-kind={item.category}>{item.title}</small>
                    ))}
                    {events.length > 2 && <em>+{events.length - 2}</em>}
                  </button>
                )
              })}
            </div>
          </section>
          <aside className="sc-card sc-agenda">
            <h2>{month}월 {day}일 ({weekdays[(offset + day - 1) % 7]}) · {agenda.length}건</h2>
            {holidays[selected] && <div className="sc-holiday-note">{holidays[selected]}{year >= 2028 && ' (예상)'}</div>}
            {!agenda.length && !error && <p>등록된 일정이 없어요.</p>}
            {agenda.map((item) => (
              <button key={item.id} onClick={() => open(item)} aria-label={item.title + ' 일정 수정'}>
                <small data-kind={item.category}>{item.category}</small> {item.time || '종일'}
                <strong>{item.title}</strong>
                {item.memo && <span>{item.memo}</span>}
              </button>
            ))}
          </aside>
        </div>
        <p>개인 일정 · 현재 브라우저에만 저장돼요.</p>
      </div>
      <dialog ref={dialog} aria-labelledby="sc-title" onClose={() => setDraft(null)}>
        {draft && (
          <form onSubmit={(event) => { event.preventDefault(); save(false) }}>
            <h2 id="sc-title">{draft.id ? '일정 수정' : '일정 추가'}</h2>
            <label>제목<input required autoFocus name="title" maxLength={100} value={draft.title} onChange={change} /></label>
            <label>날짜<input type="date" required min="1000-01-01" max="9999-12-31" name="date" value={draft.date} onChange={change} /></label>
            <label>시작 시간 (비우면 종일)<input type="time" name="time" value={draft.time} onChange={change} /></label>
            <label>분류<select name="category" value={draft.category} onChange={change}>
              {categories.map((kind) => <option key={kind}>{kind}</option>)}
            </select></label>
            <label>메모<textarea rows={3} maxLength={1000} name="memo" value={draft.memo} onChange={change} /></label>
            {warning && <p role="alert">{warning}</p>}
            <div className="sc-bar">
              {draft.id && <button className="sc-delete" type="button" onClick={() => save(true)}>삭제</button>}
              <button type="button" onClick={() => dialog.current.close()}>취소</button>
              <button className="sc-primary" type="submit">저장</button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  )
}

export default Schedule
