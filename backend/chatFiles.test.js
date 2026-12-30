const test = require('node:test')
const assert = require('node:assert/strict')
const { writeMessage, download } = require('./chatMessages')
const { lockRoom, openDirect } = require('./chatRooms')

test('첨부파일 저장, 내려받기 권한과 삭제', { skip: process.env.TEST_FILE_DB !== '1' }, async () => {
  const pool = require('./config/database')
  const db = await pool.getConnection()
  try {
    await db.beginTransaction()
    const [[pair]] = await db.query(`SELECT a.COMPANY_ID companyId, a.USER_ID owner, b.USER_ID guest, c.USER_ID other
      FROM USERS a JOIN USERS b USING (COMPANY_ID) JOIN USERS c USING (COMPANY_ID)
      WHERE a.IS_APPROVED=1 AND b.IS_APPROVED=1 AND c.IS_APPROVED=1
      AND a.USER_ID<b.USER_ID AND b.USER_ID<c.USER_ID LIMIT 1`)
    assert.ok(pair, '같은 회사의 승인된 직원 세 명 필요')
    const { companyId } = pair
    const user = { companyId, userId: pair.owner }
    const { roomId } = await openDirect(db, user, { targetId: pair.guest })
    const room = await lockRoom(db, user, roomId)
    const bytes = Buffer.from([0, 255, 128, 10, 13, 39, 92])
    const files = [{ name: '한글 자료.bin', bytes }, { name: '빈 파일', bytes: Buffer.alloc(0) }]
    const { message } = await writeMessage(db, user, room, { roomId, action: 'send', text: '', files })
    assert.equal(message.attachments.length, 2)
    async function get(id, viewer) {
      const headers = {}
      const res = { set(name, value) { Object.assign(headers, typeof name === 'object' ? name : { [name]: value }); return this },
        attachment(name) { headers.name = name; return this }, sendStatus: code => code, send: body => ({ headers, body }) }
      return download(db)({ session: { user: viewer }, params: { id: String(id) } }, res)
    }
    const [first, second] = message.attachments
    for (const userId of [pair.owner, pair.guest]) {
      const { headers, body } = await get(first.id, { companyId, userId })
      assert.deepEqual(body, bytes)
      assert.equal(headers.name, '한글 자료.bin')
      assert.equal(headers['Content-Type'], 'application/octet-stream')
    }
    assert.equal((await get(second.id, user)).body.length, 0)
    assert.equal(await get(first.id, null), 401)
    assert.equal(await get(first.id, { companyId, userId: pair.other }), 404)
    assert.equal(await get(first.id, { companyId: -1, userId: pair.owner }), 404)
    await writeMessage(db, user, room, { roomId, action: 'delete', messageId: message.id })
    assert.equal(await get(first.id, user), 404)
  } finally {
    await db.rollback()
    db.release()
    await pool.end()
  }
})
