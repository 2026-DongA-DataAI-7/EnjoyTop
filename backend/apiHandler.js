// 로그인, 접속 주소, 승인 여부 확인과 트랜잭션을 모든 API에서 똑같이 처리한다.
class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
function check(ok, status, message) {
  if (!ok) throw new ApiError(status, message)
}

// operation(db, { companyId, userId }, req)의 반환값을 JSON으로 보낸다. 반환값이 없으면 204를 보낸다.
const createHandler = (pool, origin) => (operation) => async (req, res) => {
  res.set('Cache-Control', 'private, no-store')
  let db
    const rollback = []
  try {
    const user = req.session?.user
    check(user, 401, '다시 로그인해 주세요.')
    // 다른 사이트가 로그인 쿠키를 이용해 내용을 바꾸지 못하게 막는다.
    check(!req.headers.origin || req.headers.origin === origin, 403, '접속 주소를 확인해 주세요.')
    check(req.method === 'GET' || req.headers['x-workfit-request'] === '1', 403, '잘못된 요청이에요.')
    req.body ??= {}
    const scope = { companyId: user.companyId, userId: user.userId }

    db = await pool.getConnection()
    await db.beginTransaction()
    const [[member]] = await db.query(
      'SELECT 1 FROM USERS WHERE COMPANY_ID=? AND USER_ID=? AND IS_APPROVED=1', [scope.companyId, scope.userId])
    check(member, 403, '승인된 계정으로 로그인해 주세요.')
    const callbacks = []
    const result = await operation(db, scope, req, fn => callbacks.push(fn), fn => rollback.push(fn))
    await db.commit()
    rollback.length = 0
    for (const fn of callbacks) {
      try { fn() } catch (error) { console.error('저장 후 알림 실패', error) }
    }
    if (result === undefined) res.sendStatus(204)
    else res.json(result)
  } catch (error) {
    await db?.rollback().catch(() => {})
    await Promise.allSettled(rollback.map(fn => fn()))
    const known = error instanceof ApiError
    if (!known) console.error('API 오류', req.method, req.path, error)
    res.status(known ? error.status : 500)
      .json({ message: known ? error.message : '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' })
  } finally {
    db?.release()
  }
}

module.exports = { check, createHandler }
