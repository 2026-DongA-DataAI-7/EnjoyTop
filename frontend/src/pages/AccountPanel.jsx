import Preferences from './Preferences'
import { notify } from '../data/feedback'
import { problemText } from '../api/request'
import ProfileEditor from './ProfileEditor'
import { useRef, useState } from 'react'
import '../styles/Account.css'

const AccountPanel = ({
  onProfileSave, employees, relations, tones, onSaveRelations,
  page, setPage, user, policy, onSavePolicy, requests, onReview, onLogout,
}) => {
  const [draft, setDraft] = useState(policy)
  const [notice, setNotice] = useState('')
  const preferencesRef = useRef(null)
  const [showPreferences, setShowPreferences] = useState(false)
  const dialogRef = useRef(null)
  const [nextRelations, setNextRelations] = useState({})
  const [nextTones, setNextTones] = useState({})
  const [savingRelations, setSavingRelations] = useState(false)
  const [relationError, setRelationError] = useState('')
  const openRelations = () => {
    setNextRelations(relations)
    setNextTones(tones)
    setRelationError('')
    dialogRef.current.showModal()
  }
  const closeRelations = () => dialogRef.current.close()
  const submitRelations = async (event) => {
    event.preventDefault()
    if (savingRelations) return
    setSavingRelations(true)
    setRelationError('')
    try {
      await onSaveRelations(nextRelations, nextTones)
      notify('관계 설정을 저장했어요.')
      dialogRef.current?.close()
    } catch (error) {
      setRelationError(problemText(error))
    } finally {
      setSavingRelations(false)
    }
  }

  const pending = requests.filter((item) => item.status === '대기')

  const update = (key, value) => {
    setNotice('')
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  if (page === 'more') {
    return (
      <section className="account-area">
        <div className="account-content">
          <h1>내 프로필</h1>

          <article className="account-card account-identity">
            <span className="account-avatar">{user.photo ? <img src={user.photo} alt="" /> : (user.displayName || user.name).slice(0, 1)}</span>
            <div>
              <h2>{user.displayName || user.name}</h2>
              {user.statusText && <p>{user.statusText}</p>}
              <dl>
                <dt>회사</dt><dd>{policy.company}</dd>
                <dt>부서</dt><dd>{user.department}</dd>
                <dt>직급</dt><dd>{user.position}</dd>
                <dt>이메일</dt><dd>{user.contactEmail || user.email || '미등록'}</dd>
              </dl>
            </div>
            <ProfileEditor user={user} onSave={fields => {
              onProfileSave(fields)
              notify('이 브라우저에 프로필을 저장했어요.')
            }} />
          </article>

          <div className="account-card account-links">
            <button type="button" aria-haspopup="dialog" onClick={openRelations}>
              <strong>관계 설정</strong>
              <small>직원별 관계와 말투 강도</small>
            </button>

            <button type="button" aria-haspopup="dialog" onClick={() => {
              setShowPreferences(true)
              preferencesRef.current.showModal()
            }}>
              <strong>환경설정</strong>
              <small>채팅 글자 크기 · 배경 · 전송 방식 · 추천 기능</small>
            </button>

            {user.isAdmin && (
              <button type="button" onClick={() => setPage('admin')}>
                <strong>관리자 설정</strong>
                <small>기업 정보 · 기본 문체 · 가입 승인</small>
              </button>
            )}
          </div>

          <dialog ref={preferencesRef} className="wf-preferences" aria-labelledby="preferences-title"
            onClose={() => setShowPreferences(false)}>
            {showPreferences && <Preferences user={user} onClose={() => preferencesRef.current.close()} />}
          </dialog>

          <dialog ref={dialogRef} className="relation-modal" aria-labelledby="relation-heading">
            <form onSubmit={submitRelations}>
              <header>
                <div>
                  <h2 id="relation-heading">관계 설정</h2>
                  <small>직원별 관계와 말투 강도를 선택하세요.</small>
                </div>
                <button type="button" aria-label="닫기" onClick={closeRelations}>×</button>
              </header>
              <div className="relation-list">
                {employees.length === 0 && <p>표시할 직원이 없습니다.</p>}
                {employees.map(({ id, name }) => (
                  <div key={id} className="relation-person" role="group" aria-label={name}>
                    <strong>{name}</strong>
                    <label>관계
                      <select value={nextRelations[id] ?? ''} onChange={(event) => {
                        const value = event.target.value
                        setNextRelations({ ...nextRelations, [id]: value || null })
                      }}>
                        <option value="">미설정</option>
                        {['상사', '동료', '후배'].map((item) => <option key={item}>{item}</option>)}
                      </select>
                    </label>
                    <label>말투 강도
                      <select value={nextTones[id] ?? '균형'} onChange={(event) =>
                        setNextTones({ ...nextTones, [id]: event.target.value })
                      }>
                        {['격식 강조', '균형', '부드럽게'].map((item) => <option key={item}>{item}</option>)}
                      </select>
                    </label>
                  </div>
                ))}
              </div>
              <footer>
                {relationError
                  ? <small role="alert">{relationError}</small>
                  : <small>말투 강도는 이 브라우저에만 저장돼요.</small>}
                <button type="button" className="account-back" onClick={closeRelations}>취소</button>
                <button type="submit" className="account-primary" disabled={savingRelations}>
                  {savingRelations ? '저장 중…' : '저장'}
                </button>
              </footer>
            </form>
          </dialog>

          <button className="account-back" type="button" onClick={onLogout}>
            로그아웃
          </button>
        </div>
      </section>
    )
  }

  if (!user.isAdmin) return <p>관리자 권한이 필요해요.</p>

  return (
    <section className="account-area">
      <div className="account-content">
        <button className="account-back" type="button" onClick={() => setPage('more')}>
          ← 내 프로필
        </button>
        <h1>관리자 설정</h1>

        <form
          className="account-card"
          onSubmit={(e) => {
            e.preventDefault()
            if (!draft.company.trim()) {
              setNotice('기업명을 입력해 주세요.')
              return
            }
            onSavePolicy({ ...draft, company: draft.company.trim() })
            setNotice('')
            notify('설정을 저장했어요.')
          }}
        >
          <h2>기업 정보 · 정책</h2>
          <div className="policy-fields">
            <label>
              기업명
              <input required value={draft.company}
                onChange={(e) => update('company', e.target.value)} />
            </label>

            <label>
              기업 유형
              <select value={draft.companyType}
                onChange={(e) => update('companyType', e.target.value)}>
                <option>일반기업</option>
                <option>공공기관</option>
                <option>교육기관</option>
              </select>
            </label>

            <label>
              기본 문체
              <select value={draft.defaultTone}
                onChange={(e) => update('defaultTone', e.target.value)}>
                <option>해요체</option>
                <option>합쇼체</option>
              </select>
            </label>

            <label>
              가입 승인
              <select value={draft.approval}
                onChange={(e) => update('approval', e.target.value)}>
                <option>관리자 승인</option>
                <option>자동 승인</option>
              </select>
            </label>
          </div>

          
          <button className="account-primary" type="submit">설정 저장</button>
          {notice && <p role="alert">{notice}</p>}
        </form>

        <article className="account-card">
          <h2>가입 승인 <small>대기 {pending.length}명</small></h2>
          {requests.length === 0 ? (
            <p>아직 접수된 가입 신청이 없어요.</p>
          ) : (
            <div className="approval-scroll">
              <table>
                <thead>
                  <tr>
                    {['이름', '이메일', '부서 · 직급', '요청 시각', '처리'].map((title) => (
                      <th key={title} scope="col">{title}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {requests.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td>{item.email}</td>
                      <td>{item.department} · {item.position}</td>
                      <td>{new Date(item.createdAt).toLocaleString('ko-KR')}</td>
                      <td>
                        {item.status === '대기' ? (
                          <div className="approval-actions">
                            <button type="button" onClick={() => onReview(item.id, '승인')}>
                              승인
                            </button>
                            <button type="button" onClick={() => onReview(item.id, '거절')}>
                              거절
                            </button>
                          </div>
                        ) : item.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </div>
    </section>
  )
}

export default AccountPanel