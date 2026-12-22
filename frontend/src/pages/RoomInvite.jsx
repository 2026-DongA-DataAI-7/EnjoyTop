import { useLayoutEffect, useRef, useState } from 'react'
import { employees, positions, departments } from '../data/organization'

const normalize = (value) => String(value ?? '').toLowerCase().replace(/\s+/g, '')

const directory = employees.map((person) => ({
  ...person,
  department: departments.find((dept) => dept.id === person.departmentId)?.name ?? person.department,
  position: positions.find((job) => job.id === person.positionId)?.name ?? person.position,
}))

function findPeople(candidates, department, query) {
  const terms = query.trim().split(/\s+/).map(normalize)
  return candidates.filter((person) => {
    if (department && String(person.departmentId) !== department) return false
    const fields = [person.name, person.department, person.position, person.loginId].map(normalize)
    return terms.every((term) => fields.some((field) => field.includes(term)))
  })
}

const InviteView = ({ children, onClose }) => {
  const closeButton = useRef(null)
  useLayoutEffect(() => {
    const previous = document.activeElement
    closeButton.current.focus({ preventScroll: true })
    return () => {
      requestAnimationFrame(() => {
        if (previous?.isConnected && document.activeElement === document.body) previous.focus()
      })
    }
  }, [])

  return (
    <section className="invite-view" aria-labelledby="invite-heading"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}>
      <button ref={closeButton} type="button" className="invite-close"
        aria-label="채팅으로 돌아가기" onClick={onClose}>×</button>
      {children}
    </section>
  )
}

const RoomInvite = ({ room, canSetLimit, onApply, onClose }) => {
  // 본인을 포함한 전체 참여자 ID
  const memberIds = room.memberIds

  // 현재 참여 인원
  const currentCount = memberIds.length
  const initialLimit = room.type === 'group' ? room.maxMembers : 3
  const [limit, setLimit] = useState(String(initialLimit))
  const [selectedIds, setSelectedIds] = useState([])

  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const candidates = directory.filter((person) => !memberIds.includes(person.id))
  const matches = findPeople(candidates, department, query)
  const selected = candidates.filter((person) => selectedIds.includes(person.id))
  const nextCount = currentCount + selectedIds.length
  const max = canSetLimit ? Number(limit) : room.maxMembers
  const minimum = Math.max(3, nextCount)
  const validLimit = Number.isSafeInteger(max) && max >= minimum

  const limitChanged =
    canSetLimit && room.type === 'group' && max !== room.maxMembers

  const canApply =
    validLimit && (selectedIds.length > 0 || limitChanged)

  const toggleEmployee = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleStep = (delta) => {
    if (!canSetLimit) return
    const current = Number(limit) || minimum
    const next = Math.max(minimum, current + delta)
    setLimit(String(next))
  }

  return (
    <InviteView onClose={onClose}>
      <form
        className="invite-panel"
        aria-label="채팅방 초대 및 인원 설정"
        onSubmit={(e) => {
          e.preventDefault()
          if (canApply) onApply(selectedIds, max)
        }}
      >
        {/* 상단 헤더 + 인원 배지 */}
        <div className="invite-header">
          <div className="invite-title-wrap">
            <span className="invite-icon" aria-hidden="true">👤+</span>
            <strong id="invite-heading" className="invite-title">초대 및 인원 설정</strong>
          </div>
          <span className="invite-count-badge">
            현재 {currentCount}명 · 초대 후 {nextCount}명
          </span>
        </div>

        {/* 최대 인원 설정 카드 */}
        <div className="invite-limit-card">
          <div className="invite-limit-text">
            <strong>최대 인원 (나 포함)</strong>
            <small className={!validLimit ? 'invite-error' : ''}>
              {validLimit
                ? '부드럽게 인원수를 조절해 주세요'
                : `최대 인원을 ${minimum}명 이상으로 설정해 주세요.`}
            </small>
          </div>

          <div className="stepper-pill">
            <button
              type="button"
              className="stepper-btn"
              aria-label="인원 줄이기"
              disabled={!canSetLimit || (Number(limit) || minimum) <= minimum}
              onClick={() => handleStep(-1)}
            >
              −
            </button>
            <input
              type="number"
              aria-label="최대 인원"
              disabled={!canSetLimit}
              min={minimum}
              step="1"
              required
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
            />
            <button
              type="button"
              className="stepper-btn"
              aria-label="인원 늘리기"
              disabled={!canSetLimit}
              onClick={() => handleStep(1)}
            >
              +
            </button>
          </div>
        </div>

        {/* 초대할 직원 목록 */}
        <div className="invite-section">
          <span className="invite-section-label">초대할 직원</span>
          <div className="invite-filters">
            <input type="search" value={query} placeholder="이름 · 부서 · 직급 · 아이디"
              aria-label="초대할 직원 검색" onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault()
                if (event.key === 'Escape' && query) {
                  event.stopPropagation()
                  setQuery('')
                }
              }} />
            <select aria-label="부서 선택" value={department}
              onChange={(event) => setDepartment(event.target.value)}>
              <option value="">전체 부서</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>{dept.name}</option>
              ))}
            </select>
          </div>
          <div className="invite-results">
            <span role="status">검색 결과 {matches.length}명 · 선택 {selected.length}명</span>
            <button type="button" disabled={!query && !department}
              onClick={() => { setQuery(''); setDepartment('') }}>검색 초기화</button>
          </div>
          {selected.length > 0 && (
            <div className="invite-chips">
              {selected.map((person) => (
                <button key={person.id} type="button" onClick={() => toggleEmployee(person.id)}
                  aria-label={[person.department, person.name, '선택 해제'].join(' ')}>
                  {person.name} ×
                </button>
              ))}
            </div>
          )}
          {matches.length === 0 ? (
            <p className="invite-empty">{candidates.length ? '검색 조건에 맞는 직원이 없어요.' : '초대할 수 있는 직원이 없어요.'}</p>
          ) : (
            <div className="invite-member-list">
              {matches.map((person) => {
                const isSelected = selectedIds.includes(person.id)
                const isDisabled = !canSetLimit && nextCount >= max && !isSelected
                const meta = [person.department, person.position].filter(Boolean).join(' · ')

                return (
                  <label
                    key={person.id}
                    className="member-card"
                    data-selected={isSelected}
                    data-disabled={isDisabled}
                  >
                    <input
                      type="checkbox"
                      className="member-checkbox-hidden"
                      disabled={isDisabled}
                      checked={isSelected}
                      onChange={() => toggleEmployee(person.id)}
                    />
                    <div className="member-info">
                      <span className="member-avatar">{person.name?.[0] || '?'}</span>
                      <div className="member-text">
                        <strong>{person.name}</strong>
                        {meta && <span>{meta}</span>}
                      </div>
                    </div>
                    <span className="member-check-circle" aria-hidden="true">
                      {isSelected ? '✓' : ''}
                    </span>
                  </label>
                )
              })}
            </div>
          )}
        </div>

        {/* 하단 버튼 */}
        <div className="invite-actions">
          <button type="button" className="btn-cancel" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn-create" disabled={!canApply}>
            {room.type === 'group' ? '변경 적용' : '단체방 만들기'}
          </button>
        </div>
      </form>
    </InviteView>
  )
}

export default RoomInvite