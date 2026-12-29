import { holidays } from '../data/holidays'
import { notify } from '../data/feedback'
import { useState } from 'react'
import { saveSchedule, useSchedules } from '../api/scheduleApi'
import ArrowIcon from './ArrowIcon'
import MonthPicker from './MonthPicker'
import ScheduleDialog from './ScheduleDialog'
import '../styles/Schedule.css'

const dateKey = (date) => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0'),
].join('-')
const weekdays = ['일', '월', '화', '수', '목', '금', '토']

const Schedule = ({ employees, initialDate, onDateChange: setSelected }) => {
  const selected = initialDate || dateKey(new Date())
  const { items, setItems, error } = useSchedules()
  const [draft, setDraft] = useState(null)
  const today = dateKey(new Date())
  const [year, month, day] = selected.split('-').map(Number)
  const offset = new Date(year, month - 1, 1).getDay()
  const days = new Date(year, month, 0).getDate()
  const cells = Math.ceil((offset + days) / 7) * 7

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
    setDraft(item ?? { title: '', date: selected, time: '', category: '업무', memo: '' })
  }
  const save = async (item, remove) => {
    setItems(await saveSchedule(item, remove))
    if (!remove) setSelected(item.date)
    notify(remove ? '일정을 삭제했어요.' : '일정을 저장했어요.')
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
              <button className="sc-arrow" aria-label="이전 달" disabled={year === 1000 && month === 1} onClick={() => goTo(year, month - 1)}><ArrowIcon /></button>
              <MonthPicker year={year} month={month} onPick={goTo} />
              <button className="sc-arrow" aria-label="다음 달" disabled={year === 9999 && month === 12} onClick={() => goTo(year, month + 1)}><ArrowIcon next /></button>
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
              <button key={item.id} onClick={() => open(item)} aria-label={item.title + ' 일정 보기'}>
                <small data-kind={item.category}>{item.category}</small> {item.time ? item.time + ' ~ ' + item.endTime : '종일'}
                <strong>{item.title}</strong>
                {item.shared === 1 && <span>{item.ownerName}님의 초대</span>}
                {item.location && <span>장소 · {item.location}</span>}
                {item.memo && <span>{item.memo}</span>}
              </button>
            ))}
          </aside>
        </div>
        <p>초대받은 일정은 채팅에서 수락하면 표시돼요.</p>
      </div>
      {draft && <ScheduleDialog employees={employees} initial={draft} onSave={save} onClose={() => setDraft(null)} />}
    </section>
  )
}

export default Schedule
