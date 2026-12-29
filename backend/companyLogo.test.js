const test = require('node:test')
const assert = require('node:assert/strict')
const sharp = require('sharp')

test('회사 로고 저장, 조회, 삭제와 권한 검사', { skip: process.env.TEST_LOGO_DB !== '1' }, async () => {
  const pool = require('./config/database')
  const db = await pool.getConnection()
  try {
    // 이 연결에서만 보이는 임시 테이블이라 실제 로고는 건드리지 않는다.
    await db.query('CREATE TEMPORARY TABLE COMPANY_LOGOS (COMPANY_ID INT PRIMARY KEY, IMAGE MEDIUMBLOB NOT NULL)')
    const find = async (where, values = []) => (await db.query(
      'SELECT USER_ID userId, COMPANY_ID companyId FROM USERS WHERE IS_APPROVED=1 AND ' + where + ' LIMIT 1', values))[0][0]
    const admin = await find('IS_ADMIN=1')
    assert.ok(admin)
    const employee = await find('IS_ADMIN=0 AND COMPANY_ID=?', [admin.companyId])
    const other = await find('COMPANY_ID<>?', [admin.companyId])
    const changed = []
    const routes = {}
    const app = { locals: { logoChanged: id => changed.push(id) } }
    for (const method of ['get', 'post', 'put']) app[method] = (path, fn) => { routes[method + path] = fn }
    require('./routes/admin')(app, { getConnection: async () => ({
      query: db.query.bind(db), beginTransaction() {}, commit() {}, async rollback() {}, release() {},
    }) })
    async function call(route, user, body, expected = 200) {
      let status = 200
      let data
      await routes[route]({ app, session: { user }, body, headers: { 'x-workfit-request': '1' }, method: body ? 'PUT' : 'GET' },
        { set() {}, status(n) { status = n; return this }, json(value) { data = value } })
      assert.equal(status, expected, data?.message)
      return data
    }
    const read = user => call('get/api/logo', user)
    const save = (logo, expected, user = admin) => call('put/api/admin/logo', user, { logo }, expected)
    const image = async (width, height) => 'data:image/png;base64,' +
      (await sharp({ create: { width, height, channels: 4, background: '#0000' } }).png().toBuffer()).toString('base64')

    assert.equal((await read(admin)).logo, null)
    const { logo } = await save(await image(480, 128))
    assert.equal((await read(admin)).logo, logo)
    const info = await sharp(Buffer.from(logo.split(',')[1], 'base64')).metadata()
    assert.deepEqual([info.format, info.width, info.height, info.hasAlpha], ['png', 480, 128, true])
    if (employee) {
      assert.equal((await read(employee)).logo, logo)
      await save(null, 403, employee)
    }
    if (other) assert.equal((await read(other)).logo, null)
    await call('get/api/logo', undefined, undefined, 401)

    await save(await image(481, 10), 400)
    await save(await image(10, 129), 400)
    await save('data:image/png;base64,bm90YW5pbWFnZQ==', 400)
    await save('data:image/svg+xml;base64,PHN2Zy8+', 400)
    await save(undefined, 400)
    assert.equal((await read(admin)).logo, logo)

    await save(await image(100, 100))
    assert.notEqual((await read(admin)).logo, logo)
    assert.equal((await save(null)).logo, null)
    assert.equal((await read(admin)).logo, null)
    assert.deepEqual(changed, Array(3).fill(admin.companyId))
  } finally {
    db.destroy()
    await pool.end()
  }
})
