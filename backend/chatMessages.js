const { randomUUID } = require('node:crypto')
const path = require('node:path')
const fs = require('node:fs/promises')
const { check, validId } = require('./chatRooms')

const uploadRoot = path.resolve(process.env.CHAT_UPLOAD_DIR || path.join(__dirname, 'chat-files'))
const pageSize = 100
const fields = `m.MESSAGE_ID id, m.ROOM_ID roomId, m.USER_ID userId, COALESCE(u.DISPLAY_NAME,u.NAME) senderName,
  IF(m.STATUS=2,NULL,m.CONTENT) text, m.STATUS status, m.SENT_AT sentAt,
  m.EDITED_AT editedAt, m.DELETED_AT deletedAt`

async function attachMetadata(db, messages, viewerId) {
  const byId = new Map(messages.filter(m => m.status !== 2).map(m => [m.id, m]))
  if (!byId.size) return
  const [invites] = await db.query(
    `SELECT i.MESSAGE_ID messageId, i.USER_ID targetId, i.RESPONSE response,
       s.STATUS=2 cancelled, s.VERSION version, s.TITLE title, s.LOCATION location,
       DATE_FORMAT(s.START_AT,'%Y-%m-%d') date,
       IF(s.IS_ALL_DAY,'종일',CONCAT(DATE_FORMAT(s.START_AT,'%H:%i'),' ~ ',DATE_FORMAT(s.END_AT,'%H:%i'))) hours
     FROM SCHEDULE_INVITES i JOIN SCHEDULES s USING (COMPANY_ID, SCHEDULE_ID)
     WHERE i.MESSAGE_ID IN (?) AND (i.USER_ID=? OR s.USER_ID=?)`, [[...byId.keys()], viewerId, viewerId])
  for (const invite of invites) {
    const message = byId.get(invite.messageId)
    if (message.userId === viewerId && message.invite) {
      const counts = message.invite.counts
      counts[invite.response]++
      continue
    }
    if (message.userId === viewerId) {
      invite.counts = { pending: 0, accepted: 0, declined: 0 }
      invite.counts[invite.response]++
    }
    if (invite.response === 'declined' && message.userId !== viewerId) {
      message.invite = { response: invite.response, targetId: invite.targetId }
      continue
    }
    message.invite = invite
    message.text = '[일정 초대] ' + invite.title
  }
  const [files] = await db.query(
    `SELECT ATTACHMENT_ID id, MESSAGE_ID messageId, ATTACHMENT_NAME name,
            ATTACHMENT_EXT ext, ATTACHMENT_SIZE size
       FROM ATTACHMENTS WHERE MESSAGE_ID IN (?) ORDER BY ATTACHMENT_ID`, [[...byId.keys()]])
  for (const file of files) (byId.get(file.messageId).attachments ??= []).push(file)
}

// 과거 대화 및 파일 조회에도 현재 입장 시각을 적용한다.
async function history(db, { companyId, userId }, cursor) {
  if (cursor) check(validId(cursor.roomId) && validId(cursor.before))
  const [messages] = await db.query(
    `SELECT * FROM (
       SELECT ${fields}, ROW_NUMBER() OVER (PARTITION BY m.ROOM_ID ORDER BY m.MESSAGE_ID DESC) rn
         FROM MESSAGES m JOIN CHAT_MEMBERS c USING (COMPANY_ID, ROOM_ID)
         JOIN USERS u ON u.COMPANY_ID=m.COMPANY_ID AND u.USER_ID=m.USER_ID
         JOIN CHAT_ROOMS r ON r.COMPANY_ID=m.COMPANY_ID AND r.ROOM_ID=m.ROOM_ID
        WHERE c.COMPANY_ID=? AND c.USER_ID=? AND c.OUT_TIME IS NULL
          AND r.ROOM_DTIME IS NULL AND m.SENT_AT >= c.IN_TIME
          ${cursor ? 'AND m.ROOM_ID=? AND m.MESSAGE_ID<?' : ''}
     ) recent WHERE rn<=? ORDER BY id`,
    [companyId, userId, ...(cursor ? [cursor.roomId, cursor.before] : []), pageSize + 1])
  const more = messages.filter(m => m.rn > pageSize).map(m => m.roomId)
  const items = messages.filter(m => m.rn <= pageSize)
  await attachMetadata(db, items, userId)
  return { items, more }
}

async function saveFiles(db, id, files, created) {
  if (!files.length) return
  await fs.mkdir(uploadRoot, { recursive: true })
  let size = 0
  for (const file of files) {
    check(typeof file?.name === 'string' && file.name.trim() && file.name.length <= 255 &&
      !/[\\/\x00-\x1f]/.test(file.name) && Buffer.isBuffer(file.bytes), '첨부파일을 확인해 주세요.')
    size += file.bytes.length
    check(size <= 5 * 1024 * 1024, '한 번에 5MB까지 전송할 수 있습니다.')
    const ext = path.extname(file.name).slice(1)
    check(ext.length <= 20, '파일 확장자가 너무 깁니다.')
    const key = randomUUID()
    const filename = path.join(uploadRoot, key)
    await fs.writeFile(filename, file.bytes, { flag: 'wx' })
    created.push(filename)
    await db.query(
      `INSERT INTO ATTACHMENTS (MESSAGE_ID, ATTACHMENT_NAME, ATTACHMENT_EXT, ATTACHMENT_SIZE,
         ATTACHMENT_PATH, ATTACHMENT_SERVER_NAME) VALUES (?,?,?,?,?,?)`,
      [id, file.name, ext || null, file.bytes.length, 'chat-files/', key])
  }
}

async function writeMessage(db, { companyId, userId }, room, payload, created) {
  const { roomId, action, files = [] } = payload
  let id = payload.messageId
  check(Array.isArray(files) && files.length <= 10, '파일은 한 번에 10개까지 전송할 수 있습니다.')
  const text = typeof payload.text === 'string' ? payload.text.trim() : ''
  check(text.length <= 3000, '메시지는 3,000자까지 입력할 수 있습니다.')
  if (action === 'send') {
    check(room.kind || (room.members.length === 2 && room.members.every(m => m.approved)), '종료된 대화입니다.')
    check(text || files.length, '메시지를 입력해 주세요.')
    // 같은 초에 초대 직후 전송하더라도 새 참여자의 IN_TIME보다 앞서지 않도록 한다.
    const [result] = await db.query(
      `INSERT INTO MESSAGES (COMPANY_ID, ROOM_ID, USER_ID, CONTENT, SENT_AT)
       SELECT ?,?,?,?,GREATEST(NOW(), MAX(IN_TIME)) FROM CHAT_MEMBERS
        WHERE COMPANY_ID=? AND ROOM_ID=? AND OUT_TIME IS NULL`,
      [companyId, roomId, userId, text || null, companyId, roomId])
    id = result.insertId
    await saveFiles(db, id, files, created)
  } else {
    check(validId(id) && ['edit', 'delete'].includes(action))
    const [result] = await db.query(
      `UPDATE MESSAGES m JOIN CHAT_MEMBERS c USING (COMPANY_ID, ROOM_ID, USER_ID)
          SET ${action === 'delete'
            ? 'm.STATUS=2, m.DELETED_AT=GREATEST(NOW(),m.SENT_AT)'
            : 'm.STATUS=1, m.CONTENT=?, m.EDITED_AT=GREATEST(NOW(),m.SENT_AT)'}
        WHERE m.COMPANY_ID=? AND m.ROOM_ID=? AND m.USER_ID=? AND m.MESSAGE_ID=?
          AND m.STATUS<>2 AND c.OUT_TIME IS NULL AND m.SENT_AT>=c.IN_TIME
          AND NOT EXISTS (SELECT 1 FROM SCHEDULE_INVITES i WHERE i.MESSAGE_ID=m.MESSAGE_ID)
          AND (? OR EXISTS (SELECT 1 FROM ATTACHMENTS a WHERE a.MESSAGE_ID=m.MESSAGE_ID))`,
      [...(action === 'edit' ? [text || null] : []), companyId, roomId, userId, id, action === 'delete' || !!text])
    check(result.affectedRows, '본인이 작성한 메시지만 변경할 수 있습니다.')
  }
  const [[message]] = await db.query(
    `SELECT ${fields} FROM MESSAGES m JOIN USERS u USING (COMPANY_ID, USER_ID)
      WHERE m.MESSAGE_ID=? AND m.COMPANY_ID=? AND m.ROOM_ID=?`, [id, companyId, roomId])
  await attachMetadata(db, [message], userId)
  const [eligible] = await db.query(
    `SELECT USER_ID id FROM CHAT_MEMBERS JOIN USERS USING (COMPANY_ID, USER_ID)
      WHERE COMPANY_ID=? AND ROOM_ID=? AND OUT_TIME IS NULL AND IN_TIME<=? AND IS_APPROVED=1`,
    [companyId, roomId, message.sentAt])
  return { roomId, message, action, recipients: eligible.map(row => row.id) }
}

function download(pool) {
  return async (req, res) => {
    const user = req.session.user
    if (!user) return res.sendStatus(401)
    const [[file]] = await pool.query(
      `SELECT a.ATTACHMENT_SERVER_NAME fileKey, a.ATTACHMENT_NAME name FROM ATTACHMENTS a
         JOIN MESSAGES m USING (MESSAGE_ID)
         JOIN CHAT_MEMBERS c ON c.COMPANY_ID=m.COMPANY_ID AND c.ROOM_ID=m.ROOM_ID
         JOIN USERS u ON u.COMPANY_ID=c.COMPANY_ID AND u.USER_ID=c.USER_ID
        WHERE a.ATTACHMENT_ID=? AND c.COMPANY_ID=? AND c.USER_ID=? AND c.OUT_TIME IS NULL
          AND u.IS_APPROVED=1 AND m.STATUS<>2 AND m.SENT_AT>=c.IN_TIME`,
      [Number(req.params.id), user.companyId, user.userId])
    if (!file || !/^[a-f0-9-]{36}$/.test(file.fileKey)) return res.sendStatus(404)
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; sandbox" })
    res.download(path.join(uploadRoot, file.fileKey), file.name, {
      headers: { 'Content-Type': 'application/octet-stream' },
    }, err => { if (err && !res.headersSent) res.sendStatus(404) })
  }
}

module.exports = { history, writeMessage, download }
