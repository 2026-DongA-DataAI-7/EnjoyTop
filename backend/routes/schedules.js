const { check, createHandler } = require('../apiHandler')
const { openDirect, lockRoom, ChatError, validId } = require('../chatRooms')
const { writeMessage } = require('../chatMessages')

const conflict = '일정이 변경됐어요. 새로고침 후 다시 확인해 주세요.'
const categories = ['업무', '회의', '마감', '개인']

function normalize(body) {
  const { date, time = '', endTime = '', category, chatKey } = body
  const field = (value, max) => {
    check(typeof value === 'string' && value.length <= max, 400, '입력 내용과 길이를 확인해 주세요.')
    return value.trim()
  }
  const title = field(body.title, 200)
  const location = field(body.location ?? '', 200) || null
  const content = field(body.memo ?? '', 1000) || null
  check(title && categories.includes(category), 400, '제목과 분류를 확인해 주세요.')
  check(typeof date === 'string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date), 400, '날짜를 확인해 주세요.')
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/
  check(!endTime || (typeof time === 'string' && typeof endTime === 'string' &&
    clock.test(time) && clock.test(endTime) && endTime > time), 400, '시작 시간과 그보다 늦은 종료 시간을 입력해 주세요.')
  const start = date + ' ' + (endTime ? time + ':00' : '00:00:00')
  const end = date + ' ' + (endTime ? endTime + ':00' : '23:59:59')
  return { TITLE: title, CATEGORY: category, LOCATION: location, CONTENT: content,
    START_AT: start, END_AT: end, IS_ALL_DAY: Number(!endTime), CHAT_KEY: field(chatKey ?? '', 512) || null }
}

async function list(db, { companyId, userId }) {
  const [items] = await db.query(
    `SELECT s.SCHEDULE_ID id, s.TITLE title, s.CATEGORY category, s.VERSION version,
       COALESCE(s.CONTENT,'') memo, COALESCE(s.LOCATION,'') location,
       DATE_FORMAT(s.START_AT,'%Y-%m-%d') date,
       IF(s.IS_ALL_DAY,'',DATE_FORMAT(s.START_AT,'%H:%i')) time,
       IF(s.IS_ALL_DAY,'',DATE_FORMAT(s.END_AT,'%H:%i')) endTime,
       IF(s.USER_ID=?,s.CHAT_KEY,NULL) chatKey, s.USER_ID<>? shared, u.NAME ownerName
     FROM SCHEDULES s JOIN USERS u USING (COMPANY_ID, USER_ID)
     WHERE s.COMPANY_ID=? AND s.STATUS<>2 AND (s.USER_ID=? OR EXISTS (
       SELECT 1 FROM SCHEDULE_INVITES i WHERE i.SCHEDULE_ID=s.SCHEDULE_ID
       AND i.COMPANY_ID=s.COMPANY_ID AND i.USER_ID=? AND i.RESPONSE='accepted'))`,
    [userId, userId, companyId, userId, userId])
  const [guests] = await db.query(
    `SELECT i.SCHEDULE_ID id, i.USER_ID userId, i.RESPONSE response, u.NAME name
     FROM SCHEDULE_INVITES i JOIN USERS u USING (COMPANY_ID, USER_ID)
     JOIN SCHEDULES s ON s.SCHEDULE_ID=i.SCHEDULE_ID AND s.COMPANY_ID=i.COMPANY_ID
     WHERE s.COMPANY_ID=? AND s.USER_ID=? AND s.STATUS<>2`, [companyId, userId])
  const byId = new Map(items.map(item => [item.id, item]))
  for (const guest of guests) (byId.get(guest.id).guests ??= []).push(guest)
  return items
}

async function save(db, user, req, afterCommit) {
  const { companyId, userId } = user
  const { id, version, targetId, targetIds = targetId == null ? [] : [targetId] } = req.body
  const remove = req.method === 'DELETE'
  if (id != null || remove) check(validId(id) && validId(version), 400, conflict)
  const fields = remove ? null : normalize(req.body)
  let scheduleId = id
  check(Array.isArray(targetIds) && targetIds.every(id => validId(id) && id !== userId),
    400, '초대할 직원을 확인해 주세요.')
  const targets = remove ? [] : [...new Set(targetIds)].sort((a, b) => a - b)
  if (fields?.CHAT_KEY) {
    await db.query('SELECT USER_ID FROM USERS WHERE COMPANY_ID=? AND USER_ID=? FOR UPDATE', [companyId, userId])
    const [[duplicate]] = await db.query(
      'SELECT 1 FROM SCHEDULES WHERE COMPANY_ID=? AND USER_ID=? AND CHAT_KEY=? AND STATUS<>2 AND SCHEDULE_ID<>? FOR UPDATE',
      [companyId, userId, fields.CHAT_KEY, id ?? 0])
    check(!duplicate, 409, '이미 등록된 일정이에요.')
  }
  if (id != null || remove) {
    const [result] = await db.query(
      `UPDATE SCHEDULES SET VERSION=VERSION+1, ${remove
        ? 'STATUS=2, DELETED_AT=NOW()' : '?, STATUS=1, EDITED_AT=NOW()'}
       WHERE COMPANY_ID=? AND USER_ID=? AND SCHEDULE_ID=? AND VERSION=? AND STATUS<>2`,
      [...(remove ? [] : [fields]), companyId, userId, id, version])
    check(result.affectedRows, 409, conflict)
  } else {
    const [result] = await db.query('INSERT INTO SCHEDULES SET ?', [{ ...fields, COMPANY_ID: companyId, USER_ID: userId }])
    scheduleId = result.insertId
  }
  const [guests] = await db.query('SELECT USER_ID id, RESPONSE response FROM SCHEDULE_INVITES WHERE SCHEDULE_ID=? FOR UPDATE', [scheduleId])
  const recipients = guests.filter(g => g.response !== 'declined').map(g => g.id)
  check(!guests.some(g => targets.includes(g.id)), 409, '이미 초대한 직원이에요.')
  const groupId = req.body.groupRoomId
  if (groupId != null) check(validId(groupId) && targets.length, 400, '단체방을 확인해 주세요.')
  const batches = groupId ? [targets] : targets.map(id => [id])
  for (const batch of batches) {
    let roomId = groupId
    let locked
    try {
      if (!roomId) roomId = (await openDirect(db, user, { targetId: batch[0] })).roomId
      locked = await lockRoom(db, user, roomId)
    } catch (error) {
      if (!(error instanceof ChatError)) throw error
      check(false, 400, error.message)
    }
    const members = locked.members.filter(m => m.id !== userId)
    check(!!locked.kind === !!groupId && members.length === batch.length &&
      members.every(m => m.approved && batch.includes(m.id)), 409,
    '채팅방 참여자가 변경됐어요. 초대 대상을 다시 확인해 주세요.')
    const { message } = await writeMessage(db, user, locked, {
      roomId, action: 'send', text: '[일정 초대] ' + fields.TITLE,
    }, [])
    await db.query('INSERT INTO SCHEDULE_INVITES (SCHEDULE_ID, COMPANY_ID, USER_ID, MESSAGE_ID) VALUES ?',
      [batch.map(id => [scheduleId, companyId, id, message.id])])
    recipients.push(...batch)
  }
  afterCommit(() => req.app.locals.scheduleChanged(companyId, [userId, ...recipients]))
  return list(db, user)
}

async function respond(db, { companyId, userId }, req, afterCommit) {
  const { messageId, response, version } = req.body
  check(validId(messageId) && validId(version) && ['accepted', 'declined'].includes(response), 400, '초대를 확인해 주세요.')
  const [[invite]] = await db.query(
    `SELECT s.USER_ID ownerId FROM SCHEDULE_INVITES i JOIN SCHEDULES s USING (COMPANY_ID,SCHEDULE_ID)
     JOIN MESSAGES m ON m.MESSAGE_ID=i.MESSAGE_ID AND m.COMPANY_ID=i.COMPANY_ID
     JOIN CHAT_MEMBERS c ON c.COMPANY_ID=i.COMPANY_ID AND c.ROOM_ID=m.ROOM_ID AND c.USER_ID=i.USER_ID
     WHERE i.COMPANY_ID=? AND i.USER_ID=? AND i.MESSAGE_ID=? AND i.RESPONSE='pending'
     AND s.STATUS<>2 AND s.VERSION=? AND m.STATUS<>2 AND c.OUT_TIME IS NULL AND m.SENT_AT>=c.IN_TIME FOR UPDATE`,
    [companyId, userId, messageId, version])
  check(invite, 409, '이미 처리했거나 변경된 초대예요. 다시 확인해 주세요.')
  await db.query('UPDATE SCHEDULE_INVITES SET RESPONSE=?, RESPONDED_AT=NOW() WHERE MESSAGE_ID=? AND COMPANY_ID=? AND USER_ID=?',
    [response, messageId, companyId, userId])
  afterCommit(() => req.app.locals.scheduleChanged(companyId, [userId, invite.ownerId]))
}

module.exports = (app, pool, origin) => {
  const handler = createHandler(pool, origin)
  app.get('/api/schedules', handler(list))
  app.post('/api/schedules', handler(save))
  app.delete('/api/schedules', handler(save))
  app.post('/api/schedules/respond', handler(respond))
}
