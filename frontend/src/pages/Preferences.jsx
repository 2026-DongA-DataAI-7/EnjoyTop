import { backgroundStyle, loadBackground } from '../data/chatBackground'
import { useState } from 'react'
import { defaults, readPreferences, savePreferences } from '../data/preferences'
import { notify } from '../data/feedback'
import { askDesktop, desktopState, rememberAsked } from '../data/desktopNotice'
import '../styles/Preferences.css'

const options = [
  ['enter', 'Enter 키로 메시지 전송'],
  ['replies', '추천 답장 표시'],
  ['nearby', '주변 음식점 · 카페 추천 표시'],
  ['schedule', '채팅 일정 추가 제안 표시']
]

function Preferences({ user, onClose }) {
  const [draft, setDraft] = useState(() => readPreferences(user))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [desktop, setDesktop] = useState(desktopState)
  const [mode, setMode] = useState(() => !draft.urban ? 'off' : draft.wallpaper ? 'photo' : 'city')
  const preview = { transparency: draft.transparency, urban: mode !== 'off', wallpaper: mode === 'photo' ? draft.wallpaper : '' }
  const missing = mode === 'photo' && !draft.wallpaper
  async function choose(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      update('wallpaper', await loadBackground(file))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  function update(name, value) {
    setDraft(previous => ({ ...previous, [name]: value }))
    setError('')
  }
  function submit(event) {
    event.preventDefault()
    try {
      if (busy || missing) return
      savePreferences(user, { ...draft, ...preview })
    } catch {
      setError('저장하지 못했어요. 브라우저의 저장 공간과 사이트 저장 권한을 확인해 주세요.')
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
      <label>채팅방 배경
        <select value={mode} disabled={busy} onChange={e => { setMode(e.target.value); setError('') }}>
          <option value="city">기본 도시</option>
          <option value="photo">내 이미지</option>
          <option value="off">배경 없음</option>
        </select>
      </label>
      {mode === 'photo' && <>
        <input type="file" aria-label="배경 이미지 선택" disabled={busy}
          accept="image/jpeg,image/png,image/webp" onChange={choose} />
        <small>{busy ? '사진을 준비하고 있어요…' : 'JPG, PNG, WebP · 최대 10MB · 이 브라우저에만 저장'}</small>
      </>}
      {mode !== 'off' && (
        <label className="wf-fade">배경 투명도
          <input type="range" min="0" max="100" step="5" value={draft.transparency}
            aria-label="배경 투명도" aria-valuetext={draft.transparency + '%'}
            onChange={e => update('transparency', Number(e.target.value))} />
          <output>{draft.transparency}%</output>
        </label>
      )}
      <div className="wf-background-preview" style={missing ? {} : backgroundStyle(preview)}>
        <span>{missing ? '사진을 선택해 주세요' : '대화 배경 미리보기'}</span>
      </div>
      {options.map(([name, label]) => (
        <label key={name}>{label}
          <input type="checkbox" checked={draft[name]} onChange={e => update(name, e.target.checked)} />
        </label>
      ))}
      <div className="wf-desktop">윈도우 채팅 알림
        {desktop === 'default'
          ? <button type="button" onClick={async () => { rememberAsked(); setDesktop(await askDesktop()) }}>켜기</button>
          : <span>{{ granted: '켜짐', denied: '차단됨' }[desktop] ?? '사용할 수 없음'}</span>}
      </div>
      {desktop === 'granted' && <small>브라우저를 최소화해도 알려드려요. 끄려면 주소창 왼쪽의 사이트 설정에서 알림을 꺼 주세요.</small>}
      {desktop === 'denied' && <small>주소창 왼쪽의 사이트 설정에서 알림을 허용한 뒤 새로고침해 주세요.</small>}
      {desktop === 'unsupported' && <small>localhost 또는 https 주소로 접속해야 쓸 수 있어요.</small>}
      {!draft.enter && <small>메시지는 전송 버튼으로 보낼 수 있어요.</small>}
      {error && <p role="alert">{error}</p>}
      <div className="wf-actions">
        <button type="button" disabled={busy} onClick={() => { setMode(defaults.urban ? 'city' : 'off'); setDraft({ ...defaults }); setError('') }}>기본값 복원</button>
        <button type="button" onClick={onClose}>취소</button>
        <button type="submit" disabled={busy || missing}>저장</button>
      </div>
    </form>
  )
}

export default Preferences
