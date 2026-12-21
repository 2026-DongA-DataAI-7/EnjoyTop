import { useState } from 'react'
import { employees } from '../data/organization'

const RoomInvite = ({ room, canSetLimit, onApply, onClose }) => {
  const memberIds = room.memberIds ?? [room.employee.id]
  const currentCount = memberIds.length + 1 // 로그인한 나까지 포함
  const initialLimit = room.type === 'group' ? room.maxMembers : 3
  const [limit, setLimit] = useState(String(initialLimit))
  const [selectedIds, setSelectedIds] = useState([])

  const candidates = employees.filter((person) => !memberIds.includes(person.id))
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

  return (
    <form
      className="room-invite"
      aria-label="채팅방 초대 및 인원 설정"
      onSubmit={(e) => {
        e.preventDefault()
        if (canApply) onApply(selectedIds, max)
      }}
    >
      <strong>초대 및 인원 설정</strong>

      <label>
        최대 인원 (나 포함)
        <input
          disabled={!canSetLimit}
          min={minimum}
          step="1"
          required
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
      </label>

      <fieldset>
        <legend>초대할 직원</legend>
        {candidates.length === 0 && <p>초대할 수 있는 직원이 없어요.</p>}
        {candidates.map((person) => (
          <label key={person.id}>
            <input
              type="checkbox"
              disabled={
                !canSetLimit &&
                nextCount >= max &&
                !selectedIds.includes(person.id)
              }
              checked={selectedIds.includes(person.id)}
              onChange={() => toggleEmployee(person.id)}
            />
            {person.name}
          </label>
        ))}
      </fieldset>

      <small>
        현재 {currentCount}명 · 초대 후 {nextCount}명
        {!validLimit && ` · 최대 인원을 ${minimum}명 이상으로 설정해 주세요.`}
      </small>

      <div>
        <button type="button" onClick={onClose}>취소</button>
        <button type="submit" disabled={!canApply}>
          {room.type === 'group' ? '변경 적용' : '단체방 만들기'}
        </button>
      </div>
    </form>
  )
}

export default RoomInvite