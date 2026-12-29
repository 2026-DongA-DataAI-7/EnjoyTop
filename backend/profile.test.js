const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs/promises')
const sharp = require('sharp')

test('프로필 저장, 직원 조회, 사진 접근 제한과 삭제', { skip: process.env.TEST_PROFILE_DB !== '1' }, async () => {
  const pool = require('./config/database')
  const db = await pool.getConnection()
  const files = new Set()
  try {
    await db.beginTransaction()
    const [[user]] = await db.query('SELECT COMPANY_ID companyId, USER_ID userId FROM USERS WHERE IS_APPROVED=1 LIMIT 1 FOR UPDATE')
    assert.ok(user)
    // 실제 사진은 건드리지 않고, 테스트 트랜잭션 안에서만 연결을 비운다.
    await db.query('UPDATE USERS SET PROFILE_IMAGE=NULL WHERE COMPANY_ID=? AND USER_ID=?', [user.companyId, user.userId])
    const routes = {}
    const app = { locals: { profileChanged() {} }, put(_, fn) { routes.save = fn }, get(_, fn) { routes.image = fn } }
    const query = db.query.bind(db)
    require('./routes/profile')(app, { query, getConnection: async () => ({
      query, beginTransaction() {}, commit() {}, async rollback() {}, release() {},
    }) })
    async function save(photo, expected = 200) {
      let status = 200
      let data
      await routes.save({ app, session: { user }, headers: { 'x-workfit-request': '1' }, method: 'PUT',
        body: { displayName: '프로필 테스트', contactEmail: 'test@example.com', statusText: '회의 중', photo } },
      { set() {}, status(n) { status = n; return this }, json(value) { data = value } })
      assert.equal(status, expected)
      return data
    }
    await save('data:image/jpeg;base64,bm90YW5pbWFnZQ==', 400)
    const bytes = await sharp({ create: { width: 256, height: 256, channels: 3, background: '#6a69c7' } }).jpeg().toBuffer()
    const { photoKey } = await save('data:image/jpeg;base64,' + bytes.toString('base64'))
    assert.match(photoKey, /^[a-f0-9-]{36}\.jpg$/)
    const filename = path.join(__dirname, 'profile-images', photoKey)
    files.add(filename)
    const person = (await require('./chatRooms').directory(db, user)).find(p => p.id === user.userId)
    assert.equal(person.photoKey, photoKey)
    assert.equal(person.name, '프로필 테스트')
    assert.equal(person.statusText, '회의 중')
    assert.equal(person.contactEmail, 'test@example.com')
    const image = viewer => routes.image({ session: { user: viewer }, params: { key: photoKey } },
      { set() {}, sendStatus: n => n, sendFile: (name, options) => path.join(options.root, name) })
    assert.equal(await image(user), filename)
    const [[colleague]] = await db.query(
      'SELECT COMPANY_ID companyId, USER_ID userId FROM USERS WHERE COMPANY_ID=? AND USER_ID<>? AND IS_APPROVED=1 LIMIT 1',
      [user.companyId, user.userId])
    if (colleague) assert.equal(await image(colleague), filename)
    assert.equal(await image(null), 401)
    assert.equal(await image({ ...user, companyId: -1 }), 404)
    assert.equal((await sharp(filename).metadata()).width, 256)
    assert.equal((await save()).photoKey, photoKey)
    assert.equal((await save(null)).photoKey, null)
    assert.equal(await image(user), 404)
    await assert.rejects(fs.stat(filename), { code: 'ENOENT' })
  } finally {
    await db.rollback()
    db.release()
    await pool.end()
    for (const filename of files) await fs.rm(filename, { force: true })
  }
})
