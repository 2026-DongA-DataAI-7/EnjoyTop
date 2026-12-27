const { check, createHandler } = require('../apiHandler')

// RELATIONS.RELATION_TYPE 값. 순서를 바꾸면 이미 저장된 관계의 뜻이 달라지므로 뒤에만 추가한다.
const relationNames = ['상사', '동료', '후배']

async function read(db, { companyId, userId }) {
  const [rows] = await db.query(
    'SELECT TARGET_ID targetId, RELATION_TYPE type FROM RELATIONS WHERE COMPANY_ID=? AND USER_ID=?', [companyId, userId])
  const known = rows.filter(row => relationNames[row.type])
  return { relations: Object.fromEntries(known.map(row => [row.targetId, relationNames[row.type]])) }
}

// { 직원 번호: 관계 } 중 보낸 직원만 바꾼다. 값이 null이면 관계를 지운다.
async function save(db, scope, { body }) {
  const { relations } = body
  check(relations && typeof relations === 'object' && !Array.isArray(relations), 422, '관계 설정을 확인해 주세요.')
  const entries = Object.entries(relations).map(([id, name]) => [Number(id), name])
  check(entries.length <= 1000 && entries.every(([id, name]) =>
    Number.isSafeInteger(id) && id > 0 && id !== scope.userId && (name === null || relationNames.includes(name))),
  422, '관계 설정을 확인해 주세요.')

  const { companyId, userId } = scope
  const cleared = entries.filter(([, name]) => name === null).map(([id]) => id)
  if (cleared.length) {
    await db.query('DELETE FROM RELATIONS WHERE COMPANY_ID=? AND USER_ID=? AND TARGET_ID IN (?)', [companyId, userId, cleared])
  }
  for (const [type, name] of relationNames.entries()) {
    const targets = entries.filter(entry => entry[1] === name).map(([id]) => id)
    if (!targets.length) continue
    // 같은 회사의 승인된 직원만 저장된다.
    await db.query(
      `INSERT INTO RELATIONS (COMPANY_ID, USER_ID, TARGET_ID, RELATION_TYPE)
       SELECT COMPANY_ID, ?, USER_ID, ? FROM USERS WHERE COMPANY_ID=? AND USER_ID IN (?) AND IS_APPROVED=1
       ON DUPLICATE KEY UPDATE RELATION_TYPE=?`, [userId, type, companyId, targets, type])
  }
  return read(db, scope)
}

module.exports = function registerRelations(app, pool, origin) {
  const handle = createHandler(pool, origin)
  app.get('/api/relations', handle(read))
  app.put('/api/relations', handle(save))
}
