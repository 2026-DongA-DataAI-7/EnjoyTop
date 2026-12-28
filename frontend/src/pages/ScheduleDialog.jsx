import { problemText } from '../api/request'
import { useEffect, useRef, useState } from 'react'
import { confirmAction } from '../data/feedback'
import '../styles/Schedule.css'

const categories = ['업무', '회의', '마감', '개인']

// 일정 관리와 채팅에서 같은 창을 사용해요. onSave가 오류를 내면 창을 닫지 않고 이유를 보여줘요.
const ScheduleDialog = ({ employees, initial, initialGuests = [], groupRoomId, onSave, onClose }) => {
  const [draft, setDraft] = useState(initial)
  const [warning, setWarning] = useState('')
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState(initialGuests)
  const sendToGroup = !!groupRoomId && selected.length > 0 && selected.length === initialGuests.length &&
    selected.every(p => initialGuests.some(member => member.id === p.id))
  const available = employees.filter(p => !draft.guests?.some(g => g.userId === p.id) &&
    !selected.some(person => person.id === p.id))
  const shared = !!draft.shared
  const dialog = useRef(null)

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  const change = (e) => setDraft({ ...draft, [e.target.name]: e.target.value })
  const save = async (remove) => {
    if (remove && !await confirmAction(draft.title + ' 일정을 삭제할까요?', '일정 삭제')) return
    if (shared || busy) return
    setBusy(true)
    try {
      await onSave({ ...draft, targetIds: selected.map(p => p.id), groupRoomId: sendToGroup ? groupRoomId : null }, remove)
      dialog.current?.close()
    } catch (err) {
      setWarning(problemText(err))
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="sc-dialog" aria-labelledby="sc-title" onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); save(false) }}>
        <h2 id="sc-title">{shared ? draft.ownerName + '님의 일정' : draft.id ? '일정 수정' : '일정 추가'}</h2>
        <fieldset disabled={busy || shared}>
          <label>제목<input required autoFocus name="title" maxLength={200} value={draft.title} onChange={change} /></label>
          <label>날짜<input type="date" required min="1000-01-01" max="9999-12-31" name="date" value={draft.date} onChange={change} /></label>
          <div className="sc-times">
            <label>시작 시간<input type="time" required={!!draft.endTime} name="time" value={draft.time} onChange={change} /></label>
            <label>종료 시간<input type="time" name="endTime" value={draft.endTime ?? ''} onChange={change} /></label>
          </div>
          {!draft.endTime && <small>종료 시간이 없으면 시작 시간과 관계없이 종일로 저장돼요.</small>}
          <label>장소 (선택)<input name="location" maxLength={200} value={draft.location ?? ''} onChange={change} /></label>
          <label>분류<select name="category" value={draft.category} onChange={change}>
            {categories.map((kind) => <option key={kind}>{kind}</option>)}
          </select></label>
          <label>메모<textarea rows={3} maxLength={1000} name="memo" value={draft.memo} onChange={change} /></label>
          {!shared && <>
            <label>직원 초대 (여러 명 선택 가능)
              <select value="" disabled={!available.length} onChange={event => {
                const person = available.find(p => p.id === Number(event.target.value))
                if (person) setSelected([...selected, person])
              }}>
                <option value="">{available.length ? '초대할 직원 선택' : '추가할 직원이 없어요'}</option>
                {available.map(p =>
                  <option value={p.id} key={p.id}>{p.name} · {p.department} · {p.loginId}</option>)}
              </select>
            </label>
            {!!selected.length && <div className="sc-selected">
              {selected.map(p => <button type="button" key={p.id}
                aria-label={p.name + ' 초대 목록에서 제외'}
                onClick={() => setSelected(selected.filter(person => person.id !== p.id))}>
                {p.name} · {p.department} ×
              </button>)}
            </div>}
            {draft.guests?.map(g => <small key={g.userId}>{g.name} · {{ pending: '응답 대기', accepted: '수락', declined: '거절' }[g.response]}</small>)}
            {(!!selected.length || !!draft.guests?.length) && <small>
              {sendToGroup ? '단체방에 초대 메시지 한 건을 보내요.' : '각 직원에게 1대1 채팅으로 초대를 보내요.'}
              {' '}수락하면 메모와 이후 변경 사항도 공유돼요.
            </small>}
          </>}
        </fieldset>
        {warning && <p role="alert">{warning}</p>}
        <div className="sc-bar">
          {!shared && draft.id && <button disabled={busy} className="sc-delete" type="button" onClick={() => save(true)}>삭제</button>}
          <button type="button" onClick={() => dialog.current.close()}>{shared ? '닫기' : '취소'}</button>
          {!shared && <button disabled={busy} className="sc-primary" type="submit">{selected.length ? '저장하고 ' + selected.length + '명 초대' : '저장'}</button>}
        </div>
      </form>
    </dialog>
  )
}

export default ScheduleDialog
