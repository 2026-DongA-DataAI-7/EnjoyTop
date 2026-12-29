const { check, validId } = require('./chatRooms')

// 대화 내역의 100개 페이지 제한과 별개로 현재 입장 이후의 메시지만 센다.
async function unreadCounts(db, { companyId, userId }, roomId) {
  if (roomId != null) check(validId(roomId))
  const [rows] = await db.query(
    `SELECT c.ROOM_ID roomId, COUNT(m.MESSAGE_ID) unread
       FROM CHAT_MEMBERS c JOIN USERS u USING (COMPANY_ID, USER_ID)
       JOIN CHAT_ROOMS r USING (COMPANY_ID, ROOM_ID)
       LEFT JOIN MESSAGES m ON m.COMPANY_ID=c.COMPANY_ID AND m.ROOM_ID=c.ROOM_ID
        AND m.SENT_AT>=c.IN_TIME AND m.MESSAGE_ID>COALESCE(c.LAST_READ_MESSAGE_ID,0)
        AND m.USER_ID<>c.USER_ID AND m.STATUS<>2 AND m.DELETED_AT IS NULL
      WHERE c.COMPANY_ID=? AND c.USER_ID=? AND c.OUT_TIME IS NULL AND u.IS_APPROVED=1
        AND r.ROOM_DTIME IS NULL ${roomId ? 'AND c.ROOM_ID=?' : ''}
      GROUP BY c.ROOM_ID`, [companyId, userId, ...(roomId ? [roomId] : [])])
  return Object.fromEntries(rows.map(row => [row.roomId, Number(row.unread)]))
}

async function markRead(db, { companyId, userId }, room, { roomId, messageId, membershipId }) {
  check(validId(messageId) && validId(membershipId))
  const [[target]] = await db.query(
    `SELECT c.LAST_READ_MESSAGE_ID previous FROM CHAT_MEMBERS c
       JOIN MESSAGES m USING (COMPANY_ID, ROOM_ID)
      WHERE c.COMPANY_ID=? AND c.USER_ID=? AND c.ROOM_ID=? AND c.CHAT_MEMBER_ID=?
        AND c.OUT_TIME IS NULL AND m.MESSAGE_ID=? AND m.SENT_AT>=c.IN_TIME FOR UPDATE`,
    [companyId, userId, roomId, membershipId, messageId])
  check(target, '현재 참여 중인 대화의 메시지만 읽음 처리할 수 있어요.')
  const receipt = { roomId, userId, membershipId, messageId: Math.max(target.previous ?? 0, messageId) }
  if (target.previous >= messageId) return { receipt }
  await db.query(
    'UPDATE CHAT_MEMBERS SET LAST_READ_MESSAGE_ID=?, LAST_READ_AT=NOW() WHERE CHAT_MEMBER_ID=? AND COMPANY_ID=? AND USER_ID=?',
    [messageId, membershipId, companyId, userId])
  return { receipt, recipients: room.members.filter(m => m.approved).map(m => m.id) }
}

module.exports = { unreadCounts, markRead }
