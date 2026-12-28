import { useEffect, useRef, useState } from 'react'
import { confirmAction } from '../data/feedback'
import '../styles/Schedule.css'

const categories = ['업무', '회의', '마감', '개인']

// 일정 관리와 채팅에서 같은 창을 사용해요. onSave가 오류를 내면 창을 닫지 않고 이유를 보여줘요.
const ScheduleDialog = ({ initial, onSave, onClose }) => {
  const [draft, setDraft] = useState(initial)
  const [warning, setWarning] = useState('')
  const dialog = useRef(null)

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  const change = (e) => setDraft({ ...draft, [e.target.name]: e.target.value })
  const save = async (remove) => {
    if (remove && !await confirmAction(draft.title + ' 일정을 삭제할까요?', '일정 삭제')) return
    try {
      onSave(draft, remove)
      dialog.current.close()
    } catch (err) {
      setWarning(err instanceof DOMException ? '저장 공간과 브라우저 설정을 확인해 주세요.' : err.message)
    }
  }

  return (
    <dialog ref={dialog} className="sc-dialog" aria-labelledby="sc-title" onClose={onClose}>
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
    </dialog>
  )
}

export default ScheduleDialog
