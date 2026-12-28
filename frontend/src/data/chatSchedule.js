import { readSchedule, saveSchedule } from '../api/scheduleApi'
import { notify } from './feedback'

const pad = (n) => String(n).padStart(2, '0')
const blocked = /취소|보류|미정|미확정|변경|연기|거절|어려|어렵|불가|아직|아닌|아니|않|못|안\s*(되|돼|할|함)|잠정|검토\s*(?:중|후)|예시|테스트\s*(?:입니다|이에요|예요|중|메시지|$)|만약|혹은|또는|매주|매일|마다|분\s*전|이후|이전|까지는/
const finalWords = /(?:확정(?:입니다|이에요|이야|합니다|했습니다|됐습니다|됐어요|할게요|하겠습니다|하죠|하자|해요|되었습니다|되었어요)?|뵙겠습니다|뵐게요|봬요|만나요|만납시다|진행하겠습니다|진행합니다|진행하죠|진행합시다|하기로 했습니다)[.!\s~]*$/
const agreement = /^(?:(?:네|넵|예|좋아요|좋습니다|알겠습니다|오케이|확인했습니다)[,!\s.]*)?(?:(?:그때|그 시간에|그날|그럼|그렇게|해당 시간에)\s*)?(?:뵐게요|봬요|뵙겠습니다|만나요|좋아요|좋습니다|가능합니다|하죠|진행하죠|진행해요|확정|확정입니다|확정할게요|확정하겠습니다)?[.!~\s]*$/
const events = /회의|미팅|면담|면접|약속|발표|교육|상담|워크[숍샵]|마감|일정|보고|제출|납품|접수|배포|시연|점검|검진|진료|병원|치과|예약|출장|외근|출근|퇴근|방문|세미나|행사|설명회|연차|반차|휴가|휴무|강의|수업|시험|스터디|프로젝트|회식|모임|식사|점심|저녁\s*(?:약속|식사|모임)|커피|티타임|운동|여행|생일|결혼식|데이트|동창회|출발|집합|통화|전화|화상|마치기|만나|만납|뵐|뵙|봬|보자|봐요|모이|모여|모입|밥|먹자|먹어|먹을|먹읍|가자|가요|합시다|하겠습니다|하기로|할게|하자|해요|확정|잡자|보기로|보죠|봅시다|뵈어요|봐$|가기로|가겠습니다/
// 기한이 있는 업무 요청. 물어보는 말투여도 일정 후보로 봐요.
const request = /(?<!(?:이번|다음)\s*)주(?:세요|십시오|시기|시겠|실|시면|라|면|길|셔)|줘(?!서)|줄래|부탁(?:드|해|합)/
// 이미 끝난 일은 제외하되, "3시로 확정했습니다"처럼 정해진 약속은 남겨요.
const finished = /(?:[았었했됐갔왔봤났렸졌겼냈]|드렸|보냈)(?:습니다|어요|어|네요|다)[.!~\s]*$/
const settled = /확정|기로\s*(?:했|정)|잡았|잡혔|예약/
const question = /[?？]|(?:까요|할래요?|할까|어때요?|어떠세요|괜찮아|가능해|가능하세요|가능한가요|인가요|되나요|있나요|어떻게|맞죠|맞나요|하실래요|볼래|볼까|볼까요|갈까|볼래요|할지|어때|되지|맞지|있어야|있을까|먹을래|할래|어때요|될까|괜찮을까|갈래|갈까요|먹을까|먹을까요|있니|했니)[~.! ]*$/
const uncertain = /보고\s*싶|다녀왔|지났|없|안\s*(가|와|오|해|잡|만나|먹|보|하)|하지\s*마|미뤄|미루|밀렸|무산|고민|끝났|완료했|했었|지난|아마|가능성|예정이었|잡을까|할지도|필요하면|할\s*수\s*있|언제|몇\s*시|나중에|말고|다음에|기억나|뭐\s*먹|어디서\s*(봐|만나|먹)/
const dayPattern = /오늘|금일|내일모레|내일|명일|모레|글피|(?:(이번|다음|다다음)\s*주\s*)?([월화수목금토일])요일|(?<!\d)(?:(\d{4})\s*(?:년|[-./])\s*)?(\d{1,2})\s*(?:월|[-./])\s*(\d{1,2})(?!\d)\s*일?|(?<!\d)(?:(이번|다음)\s*달\s*)?(\d{1,2})일(?!\s*(?:후|뒤|전|간))/g
const clockPattern = /정오|자정|(?<!\d)(오전|오후|아침|저녁|낮|밤|새벽|점심)?\s*(\d{1,2}|열두|열한|열|아홉|여덟|일곱|여섯|다섯|네|세|두|한)(?:\s*:\s*(\d{2})|\s*시(?!간|작|설)(?:\s*(?:(\d{1,2})\s*분|(반)))?)(?!\d)/g

// 단어 규칙에 없는 문장도 AI가 일정으로 판단하면(approved) 날짜를 읽어요.
function parseMeeting(source, now, approved) {
  const text = source.text.trim()
  if (!(approved || events.test(text) || request.test(text)) || blocked.test(text) || uncertain.test(text)) return
  if (finished.test(text) && !settled.test(text)) return
  const days = [...text.matchAll(dayPattern)]
  const times = [...text.matchAll(clockPattern)]
  if (days.length > 1 || times.length > 1 || (!days.length && !times.length)) return
  const [raw = '', week, weekday, year, month, date, offset, numbered] = days[0] ?? []
  if (!raw && /주말|다음\s*주|다다음\s*주|이번\s*주|다음\s*달|어제|그제|\d+\s*일\s*(?:뒤|후|전)/.test(text)) return
  const day = new Date(source.sentAt ?? now)
  if (!Number.isFinite(day.getTime())) return
  if (month || numbered) {
    const m = month ? Number(month)-1 : day.getMonth() + Number(offset === '다음')
    const d = Number(date ?? numbered)
    if (month && (m < 0 || m > 11)) return
    day.setFullYear(Number(year ?? day.getFullYear()), m, d)
    if (day.getDate() !== d) return
  } else if (weekday) {
    const delta = '월화수목금토일'.indexOf(weekday) - (day.getDay()+6)%7
    day.setDate(day.getDate() + (week ? delta + 7*['이번','다음','다다음'].indexOf(week) : (delta+7)%7))
  } else {
    day.setDate(day.getDate() + ({내일:1,명일:1,모레:2,내일모레:2,글피:3}[raw] ?? 0))
  }
  let time = ''
  if (times.length) {
    const [clock, period, hh, colon, minutes, half] = times[0]
    const words = '영 한 두 세 네 다섯 여섯 일곱 여덟 아홉 열 열한 열두'.split(' ')
    let hour = clock === '정오' ? 12 : clock === '자정' ? 0 : words.includes(hh) ? words.indexOf(hh) : Number(hh)
    const minute = Number(colon ?? minutes ?? (half ? 30 : 0))
    if (minute > 59 || hour > 23) return
    if (period) {
      if (!hour || hour > 12) return
      hour = hour % 12 + (/오후|저녁|낮|점심|밤/.test(period) && !(period === '밤' && hour === 12) ? 12 : 0)
    } else if (!colon && hour >= 1 && hour <= 7) hour += 12
    day.setHours(hour, minute, 0, 0)
    if (!(day > now)) return
    time = pad(hour) + ':' + pad(minute)
  } else {
    if (day < new Date(now.getFullYear(), now.getMonth(), now.getDate()) ||
      /(?:오전|오후|밤|새벽)?\s*\d+\s*(?:시|:)|\d+\s*시간\s*(?:뒤|후)|다음\s*주/.test(text.replace(raw,''))) return
  }
  const title = text.replace(raw || /^$/, ' ').replace(times[0]?.[0] || /^$/, ' ')
    .replace(finalWords,'').replace(/(가능할까요|가능하세요|할까요|하실까요|어떠세요|어때요|괜찮으세요|합시다|하죠)?[?？.!~\s]*$/, '')
    .replace(/^\s*(?:에서(?=\s)|에(?=\s)|으로|로(?=\s)|까지|,)\s*/, '').replace(/\s+/g,' ').trim()
  return {
    title: (title || '약속').slice(0,100),
    date: [day.getFullYear(), pad(day.getMonth()+1), pad(day.getDate())].join('-'),
    time,
    category: /마감|제출|납품/.test(text) ? '마감' : /회의|미팅|면담/.test(text) ? '회의' :
      /약속|병원|치과|식사|점심|데이트|생일|결혼식|운동|여행|휴가|연차|반차/.test(text) ? '개인' : '업무',
  }
}

// 메시지에서 일정 후보를 찾기만 하고 저장하지 않아요.
function findMeeting(room, previous, message, now, approved = false) {
  const text = message.text?.trim()
  if (!text || message.status === 2 || blocked.test(text) || uncertain.test(text) || (question.test(text) && !request.test(text))) return
  let source = message
  if (/^(?:응|그래|좋아|오키|ㅇㅋ|콜|OK|알겠어|넹|그래요)[.!~ ]*$/i.test(text) || agreement.test(text) && /네|넵|예|좋아|좋습|알겠|오케이|뵐게|봬요|뵙겠|확정|진행|가능합니다/.test(text)) {
    if (room.type === 'group' || !previous?.text || previous.status === 2 ||
      previous.sender === message.sender || !previous.sentAt) return
    const gap = new Date(message.sentAt ?? now) - new Date(previous.sentAt)
    if (!(gap >= 0 && gap <= 30 * 60 * 1000)) return
    if (!/(할까요|하실까요|어떠세요|어때요|합시다|하죠|하자|어때|가능하세요|가능할까요|괜찮으세요|제안|[?？]|할래|갈까|볼까|볼래|먹을래|어때요)/.test(previous.text) &&
        !text.includes('확정')) return
    source = previous
  }

  const item = parseMeeting(source, now, approved)
  if (!item) return
  const name = room.name || room.employee?.name || '채팅'
  const chatKey = JSON.stringify([room.employee?.id ?? room.id, item.date, item.time, item.title])
  return { ...item, chatKey, memo: name + ' · 채팅에서 추가한 일정' }
}

const findSaved = (entries, item) => entries.find((entry) => entry.chatKey === item.chatKey ||
  (entry.title === item.title && entry.date === item.date && entry.time === item.time && !entry.chatKey))

const answerKey = (message) => message.id + ':' + message.text

// 날짜나 시간은 있지만 단어 규칙으로 찾지 못한 최근 메시지. AI에게는 이것만 물어봐요.
function findUnclear(room, messages, answers, now = new Date()) {
  for (let index = messages.length - 1; index >= Math.max(0, messages.length - 30); index--) {
    const message = messages[index]
    if (!message.text || answerKey(message) in answers) continue
    const previous = messages[index - 1]
    if (!findMeeting(room, previous, message, now) && findMeeting(room, previous, message, now, true)) return message
  }
}

// 대화 중 일정 후보가 있는 메시지만 { 메시지 id: 후보 }로 돌려줘요.
function findMeetings(room, messages, entries, now = new Date(), answers = {}) {
  const found = {}
  messages.forEach((message, index) => {
    const item = findMeeting(room, messages[index - 1], message, now, answers[answerKey(message)])
    if (item) found[message.id] = { ...item, saved: findSaved(entries, item) }
  })
  return found
}

function loadEntries(user) {
  try { return readSchedule(user) }
  catch { return [] }
}

// 메시지에서 날짜를 찾지 못해도 일정 추가 창에 내용을 미리 채워 줘요.
function meetingDraft(room, message, now = new Date()) {
  return {
    title: (message.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 100),
    date: [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-'),
    time: '', category: '업무',
    memo: (room.name || room.employee?.name || '채팅') + ' · 채팅에서 추가한 일정',
  }
}

// 일정 추가 창에서 저장을 눌렀을 때만 저장하고, 바뀐 일정 목록을 돌려줘요.
function addMeeting(user, { title, date, time, category, chatKey, memo }) {
  const entries = readSchedule(user)
  const item = { title, date, time, category, chatKey, memo }
  if (findSaved(entries, item)) throw new Error('이미 등록된 일정이에요.')
  return saveSchedule(user, item)
}

// X로 끈 일정 제안. 누른 메시지에서만 숨기고, 메시지를 고쳐 날짜나 시간이 바뀌면 다시 보여줘요.
const skipStorage = (user) => 'workfit.scheduleSkips.v1.' + user.companyId + '.' + user.id
const skipKey = (messageId, meeting) => [messageId, meeting.date, meeting.time].join('|')

function loadSkips(user) {
  try {
    const keys = JSON.parse(localStorage.getItem(skipStorage(user)))
    return Array.isArray(keys) ? keys : []
  } catch { return [] }
}

function skipMeeting(user, key) {
  const keys = [...loadSkips(user).filter((item) => item !== key), key].slice(-500)
  try { localStorage.setItem(skipStorage(user), JSON.stringify(keys)) }
  catch { notify('브라우저 저장 공간이 부족해 다음에 다시 보일 수 있어요.') }
  return keys
}

export { answerKey, findMeetings, findUnclear, loadEntries, addMeeting, meetingDraft, loadSkips, skipKey, skipMeeting }
