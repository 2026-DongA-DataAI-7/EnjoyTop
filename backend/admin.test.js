const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')

test('기업 정책과 가입 승인, 거절, 자동 승인 및 권한 검사', { skip: process.env.TEST_ADMIN_DB !== '1' }, async t => {
  const pool = require('./config/database')
  const db = await pool.getConnection()
  try {
    await db.beginTransaction()
    const query = db.query.bind(db)
    t.mock.method(pool, 'query', query)
    const auth = require('./routes/auth')
    const [[admin]] = await query(`SELECT USER_ID userId, COMPANY_ID companyId, COMPANY_CODE code
      FROM USERS JOIN COMPANIES USING (COMPANY_ID) WHERE IS_ADMIN=1 AND IS_APPROVED=1 LIMIT 1`)
    const routes = {}
    const app = { locals: { profileChanged() {}, signupChanged() {}, disconnectSession() {} } }
    for (const method of ['get', 'post', 'put']) app[method] = (path, fn) => { routes[path] = fn }
    require('./routes/admin')(app, { getConnection: async () => ({
      query, beginTransaction() {}, commit() {}, async rollback() {}, release() {},
    }) })
    async function call(url, body, expected = 200, user = admin) {
      const method = !body ? 'GET' : url.endsWith('policy') ? 'PUT' : 'POST'
      const req = { app, url, method, body, query: {}, headers: { 'x-workfit-request': '1' },
        session: { user, regenerate(fn) { fn() } } }
      const result = await new Promise((resolve, reject) => {
        const res = { statusCode: 200, set() {}, status(code) { this.statusCode = code; return this },
          json(data) { resolve({ code: this.statusCode, data }) } }
        if (routes[url]) routes[url](req, res).catch(reject)
        else auth.handle(req, res, reject)
      })
      assert.equal(result.code, expected, result.data.message)
      return result.data
    }
    const join = async () => {
      const loginId = randomUUID()
      const credentials = { loginId, password: randomUUID(), inviteCode: admin.code }
      const data = await call('/join', { ...credentials, userName: '테스트', email: loginId + '@example.com' }, 201)
      return { id: data.user.userId, credentials }
    }
    const { policy } = await call('/api/admin')
    const updated = await call('/api/admin/policy', { ...policy, company: '테스트 기업', companyType: '교육기관',
      approval: '관리자 승인', defaultTone: '합쇼체' })
    assert.deepEqual((await call('/api/admin')).policy, updated)
    await call('/api/admin/policy', policy, 409)
    const first = await join()
    const second = await join()
    const pending = (await call('/api/admin')).requests.find(r => r.id === first.id)
    assert.equal(pending.status, '대기')
    assert.ok(pending.createdAt)
    await call('/login', first.credentials, 403)
    const [[other]] = await query('SELECT USER_ID userId,COMPANY_ID companyId FROM USERS WHERE COMPANY_ID<>? AND IS_ADMIN=1 AND IS_APPROVED=1 LIMIT 1', [admin.companyId])
    if (other) await call('/api/admin/review', { id: first.id, status: '승인' }, 409, other)
    await call('/api/admin/review', { id: first.id, status: '승인' })
    const employee = (await call('/login', first.credentials)).user
    await call('/api/admin', null, 403, employee)
    await call('/api/admin/review', { id: second.id, status: '승인' }, 403, employee)
    await call('/api/admin/review', { id: first.id, status: '거절' }, 409)
    await call('/api/admin/policy', { ...updated, approval: '자동 승인' })
    await call('/login', second.credentials, 403)
    await call('/api/admin/review', { id: second.id, status: '거절' })
    assert.match((await call('/login', second.credentials, 403)).message, /거절/)
    const third = await join()
    await call('/login', third.credentials)
    const users = await require('./chatRooms').directory(db, admin)
    assert.ok(users.some(u => u.id === third.id && u.defaultTone === '합쇼체' && u.company === updated.company))
    assert.ok(!users.some(u => u.id === second.id))
  } finally {
    await db.rollback()
    db.release()
    await pool.end()
  }
})
