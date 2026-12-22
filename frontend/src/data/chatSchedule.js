import { readSchedule, saveSchedule } from '../api/scheduleApi'

const pad = (n) => String(n).padStart(2, '0')
const blocked = /취소|보류|미정|미확정|변경|연기|거절|어려|어렵|불가|아직|아닌|아니|않|못|안\s*(되|돼|할|함)|잠정|검토|예시|테스트|만약|혹은|또는|매주|매일|마다|분\s*전|이후|이전|까지는/
const finalWords = /(?:확정(?:입니다|이에요|이야|합니다|했습니다|됐습니다|됐어요|할게요|하겠습니다|하죠|하자|해요|되었습니다|되었어요)?|뵙겠습니다|뵐게요|봬요|만나요|만납시다|진행하겠습니다|진행합니다|진행하죠|진행합시다|하기로 했습니다)[.!\s~]*$/
const agreement = /^(?:(?:네|넵|예|좋아요|좋습니다|알겠습니다|오케이|확인했습니다)[,!\s.]*)?(?:(?:그때|그 시간에|그날|그럼|그렇게|해당 시간에)\s*)?(?:뵐게요|봬요|뵙겠습니다|만나요|좋아요|좋습니다|가능합니다|하죠|진행하죠|진행해요|확정|확정입니다|확정할게요|확정하겠습니다)?[.!~\s]*$/
const dates = /오늘|내일|모레|(?<!\d)(?:(\d{4})\s*(?:년|[-./])\s*)?(\d{1,2})\s*(?:월|[-./])\s*(\d{1,2})(?!\d)\s*일?/g
const clocks = /(?<!\d)(오전|오후|아침|저녁|낮|밤)?\s*(\d{1,2})(?:\s*:\s*(\d{2})|\s*시(?:\s*(?:(\d{1,2})\s*분|(반)))?)(?!\d)/g

function parseMeeting(source, now) {
  const text = source.text.trim()
  if (!/회의|미팅|면담|면접|약속|발표|교육|상담|점심|워크숍|마감|일정|만나|뵐|뵙|봬요/.test(text) || blocked.test(text)) return
  const days = [...text.matchAll(dates)]
  const times = [...text.matchAll(clocks)]
  if (days.length !== 1 || times.length !== 1) return
  const [raw, year, month, date] = days[0]
  const day = new Date(source.sentAt ?? now)
  if (month) {
    day.setFullYear(Number(year ?? day.getFullYear()), Number(month) - 1, Number(date))
    if (day.getMonth() !== Number(month) - 1 || day.getDate() !== Number(date)) return
  } else {
    day.setDate(day.getDate() + ['오늘', '내일', '모레'].indexOf(raw))
  }
  const [clock, period, hh, colon, minutes, half] = times[0]
  let hour = Number(hh)
  const minute = Number(colon ?? minutes ?? (half ? 30 : 0))
  if (minute > 59 || hour > 23) return
  if (period) {
    if (!hour || hour > 12) return
    hour = hour % 12 + (/오후|저녁|낮|밤/.test(period) ? 12 : 0)
  } else if (!colon && hour > 0 && hour < 12) return
  day.setHours(hour, minute, 0, 0)
  if (!(day > now)) return
  const title = text.replace(raw, ' ').replace(clock, ' ').replace(finalWords, '')
    .replace(/(가능할까요|가능하세요|할까요|하실까요|어떠세요|어때요|괜찮으세요|합시다|하죠)[?？.!~\s]*$/, '')
    .replace(/^\s*(?:에|으로|로|,)\s*/, '').replace(/\s+/g, ' ').trim()
  return {
    title: (title || '약속').slice(0, 100),
    date: [day.getFullYear(), pad(day.getMonth() + 1), pad(day.getDate())].join('-'),
    time: pad(hour) + ':' + pad(minute),
    category: /마감/.test(text) ? '마감' : /회의|미팅|면담/.test(text) ? '회의' : '업무',
  }
}

function registerMeeting(user, room, previous, message, now = new Date()) {
  const text = message.text?.trim()
  if (!text || message.status === 2 || blocked.test(text) || /[?？]/.test(text)) return
  let source = message
  if (agreement.test(text) && /네|넵|예|좋아|좋습|알겠|오케이|뵐게|봬요|뵙겠|확정|진행|가능합니다/.test(text)) {
    if (room.type === 'group' || !previous?.text || previous.status === 2 ||
      previous.sender === message.sender || !previous.sentAt) return
    const gap = now - new Date(previous.sentAt)
    if (!(gap >= 0 && gap <= 30 * 60 * 1000)) return
    if (!/(할까요|하실까요|어떠세요|어때요|합시다|하죠|하자|어때|가능하세요|가능할까요|괜찮으세요|제안)/.test(previous.text) &&
        !text.includes('확정')) return
    source = previous
  } else if (!finalWords.test(text)) return

  const item = parseMeeting(source, now)
  if (!item) return
  const name = room.name || room.employee?.name || '채팅'
  const chatKey = JSON.stringify([room.employee?.id ?? room.id, item.date, item.time, item.title])
  const exists = readSchedule(user).find((entry) => entry.chatKey === chatKey ||
    (entry.title === item.title && entry.date === item.date && entry.time === item.time && !entry.chatKey))
  if (exists) return { date: exists.date, time: exists.time, duplicate: true }
  saveSchedule(user, { ...item, chatKey, memo: name + ' · 채팅에서 확정한 일정' })
  return { date: item.date, time: item.time }
}

export { registerMeeting }
