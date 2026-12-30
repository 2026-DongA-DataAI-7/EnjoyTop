import { resolveTone, toneOptions, toneLabel } from '../data/tones'
import { RefreshCw, X } from 'lucide-react'
import Preferences from './Preferences'
import { notify, confirmAction } from '../data/feedback'
import { request, problemText } from '../api/request'
import ProfileEditor from './ProfileEditor'
import ProfileAvatar from './ProfileAvatar'
import LogoEditor from './LogoEditor'
import { useEffect, useRef, useState } from 'react'
import '../styles/Account.css'

const AccountPanel = ({
  onProfileSave, employees, relations, chatEmployeeIds, tones, legacyRelations, onSaveRelations,
  page, setPage, user, onLogout, logo, onLogoChange,
}) => {
  const preferencesRef = useRef(null)
  const [showPreferences, setShowPreferences] = useState(false)
  const dialogRef = useRef(null)
  const [nextTones, setNextTones] = useState({})
  const [nextRelations, setNextRelations] = useState({})
  const [savingRelations, setSavingRelations] = useState(false)
  const [relationError, setRelationError] = useState('')
  // 관계를 정했거나 1:1 채팅방이 있는 직원만 보여줘요.
  const relatedEmployees = employees.filter(({ id }) => relations[id] || chatEmployeeIds.includes(id))
  const openRelations = () => {
    setNextRelations(relations)
    setNextTones(tones)
    setRelationError('')
    dialogRef.current.showModal()
  }
  const closeRelations = () => dialogRef.current.close()
  const submitRelations = async (event) => {
    event.preventDefault()
    if (savingRelations || legacyRelations) return
    setSavingRelations(true)
    setRelationError('')
    try {
      const changedRelations = {}, changedTones = {}
      for (const [id, relation] of Object.entries(nextRelations)) {
        if (relation !== (relations[id] ?? null)) changedRelations[id] = relation
        if (relation && nextTones[id] !== tones[id]) changedTones[id] = nextTones[id]
      }
      await onSaveRelations(changedRelations, changedTones)
      notify('관계 설정을 저장했어요.')
      dialogRef.current?.close()
    } catch (error) {
      setRelationError(problemText(error))
    } finally {
      setSavingRelations(false)
    }
  }

  if (page === 'more') {
    return (
      <section className="account-area">
        <div className="account-content">
          <h1>내 프로필</h1>

          <article className="account-card account-identity">
            <ProfileAvatar photo={user.photo} name={user.displayName || user.name} />
            <div>
              <h2>{user.displayName || user.name}</h2>
              {user.statusText && <p>{user.statusText}</p>}
              {user.profileReady && user.photo?.startsWith('data:') && (
                <small>이 사진은 현재 브라우저에만 있어요. 프로필 수정에서 저장하면 다른 기기에서도 볼 수 있어요.</small>
              )}
              <dl>
                <dt>회사</dt><dd>{user.company || '조회 중'}</dd>
                <dt>부서</dt><dd>{user.department}</dd>
                <dt>직급</dt><dd>{user.position}</dd>
                <dt>이메일</dt><dd>{user.contactEmail || user.email || '미등록'}</dd>
              </dl>
            </div>
            <ProfileEditor user={user} onSave={fields => {
              onProfileSave(fields)
              notify('프로필을 저장했어요.')
            }} />
          </article>

          <div className="account-card account-links">
            <button type="button" aria-haspopup="dialog" disabled={!tones} onClick={openRelations}>
              <strong>관계 설정</strong>
              <small>직원별 관계</small>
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
                <small>기업 정보 · 로고 · 기본 말투 · 가입 승인</small>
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
                  <small>관계를 설정했거나 1:1 채팅방이 있는 직원이 표시돼요.</small>
                </div>
                <button type="button" aria-label="닫기" onClick={closeRelations}><X size={18} aria-hidden="true" /></button>
              </header>
              <div className="relation-list">
                {relatedEmployees.length === 0 && <p>아직 표시할 직원이 없어요. 직원과 1:1 대화를 시작하면 여기에 나와요.</p>}
                {relatedEmployees.map(({ id, name }) => (
                  <div key={id} className="relation-person" role="group" aria-label={name}>
                    <strong>{name}</strong>
                    <label>관계
                      <select disabled={legacyRelations} value={nextRelations[id] ?? ''} onChange={(event) => {
                        const value = event.target.value
                        setNextRelations({ ...nextRelations, [id]: value || null })
                        setNextTones({ ...nextTones, [id]: value
                          ? resolveTone(value, nextTones[id], user.defaultTone) : undefined })
                      }}>
                        <option value="">미설정</option>
                        {['상사', '동료', '후배'].map((item) => <option key={item}>{item}</option>)}
                      </select>
                    </label>
                    <label>말투
                      <select disabled={legacyRelations || !nextRelations[id]} value={resolveTone(nextRelations[id], nextTones[id], user.defaultTone)} onChange={(event) =>
                        setNextTones({ ...nextTones, [id]: event.target.value })
                      }>
                        {toneOptions(nextRelations[id]).map((item) => <option key={item} value={item}>{toneLabel(item)}</option>)}
                      </select>
                    </label>
                  </div>
                ))}
              </div>
              <footer>
                {relationError
                  ? <small role="alert">{relationError}</small>
                  : <small>{legacyRelations ? 'DB 이전 전에는 조회만 가능해요. 말투는 기본값으로 표시돼요.' : '관계를 선택하면 말투를 설정할 수 있어요.'}</small>}
                <button type="button" className="account-back" onClick={closeRelations}>취소</button>
                <button type="submit" className="account-primary" disabled={savingRelations || legacyRelations}>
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
  return <AdminPanel setPage={setPage} logo={logo} onLogoChange={onLogoChange} />
}

function AdminPanel({ setPage, logo, onLogoChange }) {
  const [policy, setPolicy] = useState(null)
  const [companyInput, setCompanyInput] = useState(null)
  const [saving, setSaving] = useState(0)
  const [saveLabel, setSaveLabel] = useState('자동 저장')
  const queue = useRef(Promise.resolve(null))
  const [requests, setRequests] = useState([])
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const draft = policy
  const pending = requests.filter(item => item.status === '대기')
  useEffect(() => {
    let version = 0
    const refresh = async () => {
      const current = ++version
      try {
        const data = await request('admin')
        if (version !== current) return
        setPolicy(prev => !prev || prev.version <= data.policy.version ? data.policy : prev)
        // 처리 상태로 서버 정렬이 바뀌어도 현재 목록의 기존 행은 제자리에 둔다.
        setRequests(previous => {
          const rows = new Map(data.requests.map(row => [row.id, row]))
          const existing = previous.map(row => rows.get(row.id)).filter(Boolean)
          for (const row of existing) rows.delete(row.id)
          return [...rows.values(), ...existing]
        })
      } catch (err) {
        if (version === current) setNotice(problemText(err))
      }
    }
    refresh()
    window.addEventListener('signup:changed', refresh)
    return () => {
      version++
      window.removeEventListener('signup:changed', refresh)
    }
  }, [reload])

  // 기업명 입력 후 바로 다른 항목을 바꿔도 앞선 저장의 버전을 이어서 사용한다.
  function persist(key, value) {
    setSaving(n => n + 1)
    setNotice('')
    queue.current = queue.current.then(async previous => {
      const base = previous && previous.version > policy.version ? previous : policy
      try {
        const saved = await request('admin/policy', 'PUT', { ...base, [key]: value })
        setPolicy(prev => prev.version > saved.version ? prev : saved)
        setSaveLabel('저장됨')
        return saved
      } catch (err) {
        setNotice(problemText(err))
        setSaveLabel('저장 실패')
        setReload(n => n + 1)
        return base
      } finally {
        setSaving(n => n - 1)
      }
    })
    return queue.current
  }

  function saveCompany() {
    if (companyInput == null) return
    const company = companyInput.value.trim()
    setCompanyInput(null)
    if (!company) return setNotice('기업명이 비어 있어 기존 이름을 유지했어요.')
    if (companyInput.version !== policy.version) return setNotice('기업 정책이 변경됐어요. 기업명을 다시 확인해 주세요.')
    if (company !== policy.company) persist('company', company)
  }

  async function changeApproval(approval) {
    if (busy || approval === policy.approval) return
    const message = approval === '자동 승인'
      ? '회사 코드를 아는 신규 가입자가 관리자 확인 없이 로그인할 수 있어요. 기존 대기 신청은 그대로 유지돼요.'
      : '앞으로 가입하는 직원은 관리자 승인 후 로그인할 수 있어요.'
    setBusy(true)
    try {
      if (await confirmAction(message, approval + ' 적용', 'primary')) {
        await persist('approval', approval)
      }
    } finally { setBusy(false) }
  }

  async function review(item, status) {
    if (busy || !await confirmAction(
      `${item.name} (${item.loginId})님의 가입을 ${status}할까요?`,
      '가입 ' + status, status === '승인' ? 'primary' : 'danger',
    )) return
    setBusy(true)
    setNotice('')
    try {
      await request('admin/review', 'POST', { id: item.id, status })
      setRequests(prev => prev.map(row => row.id === item.id ? { ...row, status } : row))
      notify('가입 신청을 ' + status + '했어요.')
    } catch (err) { setNotice(problemText(err)) }
    finally {
      setBusy(false)
      setReload(n => n + 1)
    }
  }

  return (
    <section className="account-area">
      <div className="account-content">
        <div className="admin-toolbar">
          <button className="account-back" type="button" onClick={() => setPage('more')}>
            ← 내 프로필
          </button>
          <button className="account-back admin-refresh" type="button" disabled={busy || saving > 0}
            aria-label="새로고침" title="새로고침" onClick={() => {
              setSaveLabel('자동 저장')
              setNotice('')
              setReload(n => n + 1)
            }}>
            <RefreshCw size={18} aria-hidden="true" />
          </button>
        </div>
        <h1>관리자 설정</h1>

        {notice && <p role="alert">{notice}</p>}
        {!draft && !notice && <p>기업 설정을 불러오는 중이에요.</p>}
        {draft && <form className="account-card" onSubmit={event => { event.preventDefault(); saveCompany() }}>
          <div className="policy-heading">
            <h2>기업 정보 · 정책</h2>
            <small role="status">{saving ? '저장 중…' : companyInput ? '입력 중' : saveLabel}</small>
          </div>
          <LogoEditor logo={logo} onChange={onLogoChange} />
          <div className="policy-fields">
            <label>
              기업명
              <input required maxLength={50} disabled={busy} value={companyInput?.value ?? draft.company}
                onBlur={saveCompany}
                onChange={e => setCompanyInput({ value: e.target.value, version: companyInput?.version ?? policy.version })} />
            </label>

            <label>
              기업 유형
              <select disabled={busy} value={draft.companyType}
                onChange={(e) => persist('companyType', e.target.value)}>
                <option>일반기업</option>
                <option>공공기관</option>
                <option>교육기관</option>
              </select>
            </label>

            <label>
              기본 말투
              <select disabled={busy} value={draft.defaultTone}
                onChange={(e) => persist('defaultTone', e.target.value)}>
                <option value="해요체">{toneLabel('평이한 말')}</option>
                <option value="합쇼체">{toneLabel('높임말')}</option>
              </select>
            </label>

            <label>
              가입 승인
              <select disabled={busy} value={policy.approval}
                onChange={(e) => changeApproval(e.target.value)}>
                <option>관리자 승인</option>
                <option>자동 승인</option>
              </select>
            </label>
          </div>
          <small role="status">현재 가입 방식은 {policy.approval}입니다. 변경을 확인하면 새 신청부터 바로 적용돼요. 기존 대기 신청은 직접 처리해 주세요.</small>
          <small>개인별 말투를 지정하지 않으면 회사 기본 말투를 사용해요. 상사는 높임말이 기본이에요.</small>
        </form>}

        {draft && <article className="account-card">
          <h2>가입 승인 <small>대기 {pending.length}명</small></h2>
          {requests.length === 0 ? (
            <p>아직 접수된 가입 신청이 없어요.</p>
          ) : (
            <div className="approval-scroll" role="region" aria-label="가입 신청 목록" tabIndex={0}>
              <table>
                <colgroup>
                  <col className="approval-name" />
                  <col />
                  <col className="approval-role" />
                  <col className="approval-time" />
                  <col className="approval-result" />
                </colgroup>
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
                      <td title={item.name}>{item.name}</td>
                      <td title={item.email}>{item.email}</td>
                      <td title={`${item.department} · ${item.position}`}>{item.department} · {item.position}</td>
                      <td>{item.createdAt ? new Date(item.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '기록 없음'}</td>
                      <td>
                        {item.status === '대기' ? (
                          <div className="approval-actions">
                            <button type="button" disabled={busy} onClick={() => review(item, '승인')}>
                              승인
                            </button>
                            <button type="button" disabled={busy} onClick={() => review(item, '거절')}>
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
        </article>}
      </div>
    </section>
  )
}

export default AccountPanel
