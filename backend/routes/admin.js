const { createHandler, check } = require('../apiHandler')
const { validId } = require('../chatRooms')
const { readLogo, saveLogo } = require('../companyLogo')

async function requireAdmin(db, { companyId, userId }) {
  const [[admin]] = await db.query(
    'SELECT 1 FROM USERS WHERE COMPANY_ID=? AND USER_ID=? AND IS_ADMIN=1 AND IS_APPROVED=1 FOR SHARE',
    [companyId, userId])
  check(admin, 403, '관리자 권한이 필요해요.')
}

async function readAdmin(db, { companyId }) {
  const [[policy]] = await db.query(
    `SELECT COMPANY_NAME company, COMPANY_TYPE companyType, DEFAULT_TONE defaultTone,
            IF(AUTO_APPROVE=1,'자동 승인','관리자 승인') approval, POLICY_VERSION version
       FROM COMPANIES WHERE COMPANY_ID=?`, [companyId])
  const [requests] = await db.query(
    `SELECT u.USER_ID id, u.NAME name, u.EMAIL email, u.LOGIN_ID loginId,
            d.DEPARTMENT_NAME department, p.POSITION_NAME position, u.SIGNUP_AT createdAt,
            CASE WHEN u.IS_APPROVED=1 THEN '승인' WHEN u.REVIEWED_AT IS NULL THEN '대기' ELSE '거절' END status
       FROM USERS u JOIN DEPARTMENTS d USING (COMPANY_ID,DEPARTMENT_ID)
       JOIN POSITIONS p USING (COMPANY_ID,DEPARTMENT_ID,POSITION_ID)
      WHERE u.COMPANY_ID=? AND u.IS_ADMIN=0 AND (u.SIGNUP_AT IS NOT NULL OR u.IS_APPROVED=0 OR u.REVIEWED_AT IS NOT NULL)
      ORDER BY (u.IS_APPROVED=0 AND u.REVIEWED_AT IS NULL) DESC, u.USER_ID DESC`, [companyId])
  return { policy, requests }
}

async function savePolicy(db, user, req, afterCommit) {
  const { company, companyType, defaultTone, approval, version } = req.body
  check(typeof company === 'string' && company.trim() && company.trim().length <= 50 &&
    ['일반기업','공공기관','교육기관'].includes(companyType) &&
    ['해요체','합쇼체'].includes(defaultTone) && ['자동 승인','관리자 승인'].includes(approval) &&
    validId(version), 400, '기업명과 정책 값을 확인해 주세요.')
  const [result] = await db.query(
    `UPDATE COMPANIES SET COMPANY_NAME=?, COMPANY_TYPE=?, DEFAULT_TONE=?, AUTO_APPROVE=?,
            POLICY_VERSION=POLICY_VERSION+1 WHERE COMPANY_ID=? AND POLICY_VERSION=?`,
    [company.trim(), companyType, defaultTone, approval === '자동 승인', user.companyId, version])
  check(result.affectedRows, 409, '다른 관리자가 설정을 변경했어요. 새로고침 후 다시 확인해 주세요.')
  afterCommit(() => req.app.locals.profileChanged(user.companyId))
  return { company: company.trim(), companyType, defaultTone, approval, version: version + 1 }
}

async function review(db, user, req, afterCommit) {
  const { id, status } = req.body
  check(validId(id) && ['승인','거절'].includes(status), 400, '가입 신청을 확인해 주세요.')
  const [result] = await db.query(
    `UPDATE USERS SET IS_APPROVED=?, REVIEWED_AT=NOW(), REVIEWED_BY=?
      WHERE COMPANY_ID=? AND USER_ID=? AND IS_ADMIN=0 AND IS_APPROVED=0 AND REVIEWED_AT IS NULL`,
    [status === '승인', user.userId, user.companyId, id])
  check(result.affectedRows, 409, '이미 처리했거나 현재 회사에 없는 신청이에요.')
  afterCommit(() => req.app.locals.signupChanged(user.companyId, status === '승인'))
  return { id, status }
}

module.exports = (app, pool, origin) => {
  const admin = operation => createHandler(pool, origin)(async (db, user, ...args) => {
    await requireAdmin(db, user)
    return operation(db, user, ...args)
  })
  app.get('/api/admin', admin(readAdmin))
  app.put('/api/admin/policy', admin(savePolicy))
  app.post('/api/admin/review', admin(review))
  app.put('/api/admin/logo', admin(saveLogo))
  app.get('/api/logo', createHandler(pool, origin)(readLogo))
}
