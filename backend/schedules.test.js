// 명시적으로 실행할 때만 실제 스키마를 사용한다. 한 연결에서 테스트 후 전체 롤백.
const test = require('node:test')
const assert = require('node:assert/strict')

test('일정 등록, 채팅 초대, 수락 권한, 변경과 취소', { skip: process.env.TEST_SCHEDULE_DB !== '1' }, async () => {
  const pool = require('./config/database')
  const db = await pool.getConnection()
  try {
    await db.beginTransaction()
    const [[pair]] = await db.query(`SELECT a.COMPANY_ID companyId, a.USER_ID owner, b.USER_ID guest, c.USER_ID other
      FROM USERS a JOIN USERS b USING (COMPANY_ID) JOIN USERS c USING (COMPANY_ID)
      WHERE a.IS_APPROVED=1 AND b.IS_APPROVED=1 AND c.IS_APPROVED=1
      AND a.USER_ID<b.USER_ID AND b.USER_ID<c.USER_ID LIMIT 1`)
    assert.ok(pair, '같은 회사의 승인된 직원 세 명 필요')
    const { companyId, owner, guest, other } = pair
    const routes = {}
    const app = { locals: { scheduleChanged() {} } }
    for (const method of ['GET', 'POST', 'DELETE']) {
      app[method.toLowerCase()] = (path, fn) => { routes[method + path] = fn }
    }
    require('./routes/schedules')(app, { getConnection: async () => ({
      query: db.query.bind(db), beginTransaction() {}, commit() {}, async rollback() {}, release() {},
    }) })
    async function call(userId, method, body, expected = 200) {
      let status = 200
      let data
      const path = '/api/schedules' + (body?.response ? '/respond' : '')
      await routes[method + path]({ app, session: { user: { companyId, userId } }, method,
        path, headers: { 'x-workfit-request': '1' }, body }, {
        set() {}, status(code) { status = code; return this }, sendStatus(code) { status = code },
        json(value) { data = value },
      })
      assert.equal(status, expected, data?.message)
      return data
    }
    const title = 'test-' + Date.now()
    const draft = { title, date: '2027-01-10', time: '09:00', category: '회의', targetId: guest }
    const event = (await call(owner, 'POST', { ...draft, targetIds: [guest, other, guest] })).find(e => e.title === title)
    assert.equal(event.guests.length, 2)
    assert.ok(event.guests.every(g => g.response === 'pending'))
    assert.equal(event.time, '')
    const [[row]] = await db.query('SELECT LOCATION, IS_ALL_DAY FROM SCHEDULES WHERE SCHEDULE_ID=?', [event.id])
    assert.equal(row.LOCATION, null)
    assert.equal(row.IS_ALL_DAY, 1)
    const find = async () => (await call(guest, 'GET')).find(e => e.id === event.id)
    assert.equal(await find(), undefined)
    const { items } = await require('./chatMessages').history(db, { companyId, userId: guest })
    const msg = items.find(m => m.invite?.title === title)
    assert.equal(msg.invite.targetId, guest)
    const otherChat = await require('./chatMessages').history(db, { companyId, userId: other })
    const otherMsg = otherChat.items.find(m => m.invite?.title === title)
    assert.notEqual(otherMsg.roomId, msg.roomId)
    await call(other, 'POST', { messageId: otherMsg.id, version: 1, response: 'declined' }, 204)
    const reply = { messageId: msg.id, version: 1, response: 'accepted' }
    await call(owner, 'POST', reply, 409)
    await call(guest, 'POST', reply, 204)
    await call(guest, 'POST', reply, 409)
    assert.equal((await find()).shared, 1)
    assert.ok(!(await call(other, 'GET')).some(e => e.id === event.id))
    await call(guest, 'DELETE', event, 409)
    await call(owner, 'POST', { ...event, time: '09:00', endTime: '08:00' }, 400)
    await call(owner, 'POST', { ...event, time: '09:00', endTime: '10:00', location: '회의실' })
    const updated = await find()
    assert.equal(updated.endTime, '10:00')
    assert.equal(updated.location, '회의실')
    await call(owner, 'DELETE', event, 409)
    await call(owner, 'DELETE', updated)
    assert.equal(await find(), undefined)
    const second = (await call(owner, 'POST', draft)).find(e => e.title === title)
    const [[invitation]] = await db.query('SELECT MESSAGE_ID id FROM SCHEDULE_INVITES WHERE SCHEDULE_ID=?', [second.id])
    await call(guest, 'POST', { ...reply, messageId: invitation.id, response: 'declined' }, 204)
    await call(owner, 'POST', { ...second, title: '변경', location: '변경 장소' })
    assert.ok(!(await call(guest, 'GET')).some(e => e.id === second.id))
    const history = await require('./chatMessages').history(db, { companyId, userId: guest })
    const declined = history.items.find(m => m.id === invitation.id)
    assert.equal(declined.invite.response, 'declined')
    assert.equal(declined.invite.location, undefined)
    assert.ok(!declined.text.includes('변경'))

    const { insertId: groupRoomId } = (await db.query(
      'INSERT INTO CHAT_ROOMS (COMPANY_ID, ROOM_TYPE, ROOM_MAX, ROOM_NAME, ROOM_OWNER_ID) VALUES (?,1,3,?,?)',
      [companyId, title, owner]))[0]
    await db.query('INSERT INTO CHAT_MEMBERS (COMPANY_ID, ROOM_ID, USER_ID, RM_PERMISSION) VALUES ?',
      [[owner, guest, other].map(id => [companyId, groupRoomId, id, id === owner])])
    const groupTitle = title + '-group'
    const group = (await call(owner, 'POST', { ...draft, title: groupTitle, groupRoomId,
      targetIds: [guest, other] })).find(e => e.title === groupTitle)
    const card = async userId => {
      const chat = await require('./chatMessages').history(db, { companyId, userId })
      const messages = chat.items.filter(m => m.roomId === groupRoomId)
      assert.equal(messages.length, 1)
      return messages[0]
    }
    const sender = await card(owner)
    assert.equal(sender.invite.counts.pending, 2)
    assert.equal((await card(guest)).id, sender.id)
    assert.equal((await card(other)).id, sender.id)
    const groupReply = { ...reply, messageId: sender.id }
    await call(guest, 'POST', groupReply, 204)
    assert.equal((await card(other)).invite.response, 'pending')
    await call(other, 'POST', { ...groupReply, response: 'declined' }, 204)
    assert.deepEqual((await card(owner)).invite.counts, { pending: 0, accepted: 1, declined: 1 })
    assert.ok((await call(guest, 'GET')).some(e => e.id === group.id))
    assert.ok(!(await call(other, 'GET')).some(e => e.id === group.id))
  } finally {
    await db.rollback()
    db.release()
    await pool.end()
  }
})
