import { localId } from '../data/localId'
const scheduleKey = ({ companyId, id }) => {
  if (companyId == null || id == null) throw new Error('로그인 정보를 확인해 주세요.')
  return 'workfit.schedule.v1.' + companyId + '.' + id
}

const readSchedule = (user) => {
  const items = JSON.parse(localStorage.getItem(scheduleKey(user)) ?? '[]')
  if (!Array.isArray(items)) throw new Error('일정 데이터를 확인해 주세요.')
  return items
}

const saveSchedule = (user, item, remove = false) => {
  const items = readSchedule(user)
  const previous = items.find((entry) => entry.id === item.id)
  if (item.id && (!previous || previous.version !== item.version)) {
    throw new Error('다른 창에서 일정이 변경됐어요. 창을 닫고 다시 선택해 주세요.')
  }
  const next = items.filter((entry) => entry.id !== item.id)
  if (!remove) {
    if (!item.title.trim() || !item.date) throw new Error('제목과 날짜를 입력해 주세요.')
    next.push({ ...item, title: item.title.trim(), id: item.id ?? localId(),
      version: (item.version ?? 0) + 1 })
  }
  localStorage.setItem(scheduleKey(user), JSON.stringify(next))
  return next
}

export { readSchedule, saveSchedule, scheduleKey }
