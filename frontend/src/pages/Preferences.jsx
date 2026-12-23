import { useState } from 'react'
import { defaults, readPreferences, savePreferences } from '../data/preferences'
import { notify } from '../data/feedback'
import '../styles/Preferences.css'

const options = [
  ['urban', '도시 배경 표시'],
  ['enter', 'Enter 키로 메시지 전송'],
  ['replies', '추천 답장 표시'],
  ['nearby', '주변 음식점 추천 표시']
]

function Preferences({ user, onClose }) {
  const [draft, setDraft] = useState(() => readPreferences(user))
  const [error, setError] = useState('')
  function update(name, value) {
    setDraft(previous => ({ ...previous, [name]: value }))
    setError('')
  }
  function submit(event) {
    event.preventDefault()
    try {
      savePreferences(user, draft)
    } catch {
      setError('저장하지 못했어요. 브라우저의 사이트 저장 권한을 확인해 주세요.')
      return
    }
    onClose()
    notify('이 브라우저에 환경설정을 저장했어요.')
  }
  return (
    <form className="wf-settings" onSubmit={submit}>
      <h2 id="preferences-title">환경설정</h2>
      <small>이 브라우저에서 내 계정에만 적용돼요.</small>
      <label>채팅 글자 크기
        <select value={draft.size} onChange={e => update('size', e.target.value)}>
          <option value="small">작게</option>
          <option value="normal">기본</option>
          <option value="large">크게</option>
        </select>
      </label>
      <div className="wf-sample" data-size={draft.size}>오늘 회의는 오후 2시예요.</div>
      {options.map(([name, label]) => (
        <label key={name}>{label}
          <input type="checkbox" checked={draft[name]} onChange={e => update(name, e.target.checked)} />
        </label>
      ))}
      {!draft.enter && <small>메시지는 전송 버튼으로 보낼 수 있어요.</small>}
      {error && <p role="alert">{error}</p>}
      <div className="wf-actions">
        <button type="button" onClick={() => { setDraft({ ...defaults }); setError('') }}>기본값 복원</button>
        <button type="button" onClick={onClose}>취소</button>
        <button type="submit">저장</button>
      </div>
    </form>
  )
}

export default Preferences
