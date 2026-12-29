const test = require('node:test')
const assert = require('node:assert/strict')
const { unreadCounts, markRead } = require('./readReceipts')
const { directory, listRooms, lockRoom, ChatError } = require('./chatRooms')

test('읽음 위치, 입장 범위, 100개 초과, 동시 기기', { skip: process.env.TEST_READ_DB !== '1' }, async () => {
  const pool = require('./config/database')
  const db = await pool.getConnection()
  try {
    await db.beginTransaction()
    const [[{ companyId }]] = await db.query(
      'SELECT COMPANY_ID companyId FROM USERS WHERE IS_APPROVED=1 GROUP BY COMPANY_ID HAVING COUNT(*)>=3 LIMIT 1')
    const [people] = await db.query(
      'SELECT USER_ID userId, COMPANY_ID companyId FROM USERS WHERE COMPANY_ID=? AND IS_APPROVED=1 LIMIT 3', [companyId])
    const [sender, reader, late] = people
    const [{ insertId: roomId }] = await db.query(
      "INSERT INTO CHAT_ROOMS (COMPANY_ID,ROOM_TYPE,ROOM_MAX,ROOM_NAME,ROOM_OWNER_ID) VALUES (?,1,3,'읽음 테스트',?)",
      [companyId, sender.userId])
    await db.query('INSERT INTO CHAT_MEMBERS (COMPANY_ID,ROOM_ID,USER_ID,RM_PERMISSION) VALUES ?',
      [people.slice(0,2).map(p => [companyId,roomId,p.userId,p === sender])])
    const send = async (user, n) => db.query('INSERT INTO MESSAGES (COMPANY_ID,ROOM_ID,USER_ID,CONTENT) VALUES ?',
      [Array.from({ length: n }, () => [companyId, roomId, user.userId, 'test'])])
    await send(sender, 105)
    await send(reader, 1)
    const [messages] = await db.query('SELECT MESSAGE_ID id FROM MESSAGES WHERE ROOM_ID=? ORDER BY MESSAGE_ID', [roomId])
    await db.query('UPDATE MESSAGES SET STATUS=2, DELETED_AT=NOW() WHERE MESSAGE_ID=?', [messages[0].id])
    await db.query('INSERT INTO CHAT_MEMBERS (COMPANY_ID,ROOM_ID,USER_ID,IN_TIME) VALUES (?,?,?,NOW()+INTERVAL 1 SECOND)',
      [companyId, roomId, late.userId])
    const counts = user => unreadCounts(db, user).then(data => data[roomId])
    assert.equal(await counts(reader), 104)
    assert.equal(await counts(sender), 1)
    assert.equal(await counts(late), 0)
    const read = async (user, messageId) => {
      const locked = await lockRoom(db, user, roomId)
      const [[{ membershipId }]] = await db.query('SELECT CHAT_MEMBER_ID membershipId FROM CHAT_MEMBERS WHERE ROOM_ID=? AND USER_ID=?',
        [roomId, user.userId])
      return markRead(db, user, locked, { roomId, membershipId, messageId })
    }
    await assert.rejects(read(late, messages[5].id), ChatError)
    await read(reader, messages[99].id)
    assert.equal(await counts(reader), 5)
    assert.equal((await read(reader, messages[2].id)).receipt.messageId, messages[99].id)
    assert.equal(await counts(reader), 5)
    const rooms = await listRooms(db, reader, await directory(db, reader))
    const room = rooms.find(r => r.id === roomId)
    assert.equal(room.members.find(m => m.userId === reader.userId).readId, messages[99].id)
    const { unreadPeople } = await import('../frontend/src/data/unread.js')
    const [items] = await db.query('SELECT MESSAGE_ID id, USER_ID userId, SENT_AT sentAt, STATUS status FROM MESSAGES WHERE ROOM_ID=? ORDER BY MESSAGE_ID', [roomId])
    assert.equal(unreadPeople(items[0], room.members), 0)
    assert.equal(unreadPeople(items[99], room.members), 0)
    assert.equal(unreadPeople(items[100], room.members), 1)
    await read(reader, messages.at(-1).id)
    assert.equal(await counts(reader), 0)
    const [[row]] = await db.query('SELECT LAST_READ_AT stamp FROM CHAT_MEMBERS WHERE CHAT_MEMBER_ID=?', [room.membershipId])
    assert.ok(row.stamp)
  } finally {
    await db.rollback()
    db.release()
    await pool.end()
  }
})
