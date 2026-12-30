const { check, createHandler } = require('../apiHandler')

const { encode, decode, defaultTone, schemaReady } = require('../relationCodec')

async function read(db, { companyId, userId }, lock = false) {
  const legacy = !await schemaReady(db)
  if (legacy) {
    check(!lock, 503, '관계 설정 DB 이전이 필요해요.')
    // 이전 도중 CHECK가 해제된 상태에서는 구 코드로도 해석하지 않는다.
    const [original] = await db.query(`SELECT 1 FROM information_schema.COLUMNS c
      JOIN information_schema.TABLE_CONSTRAINTS k USING (TABLE_SCHEMA, TABLE_NAME)
      WHERE c.TABLE_SCHEMA=DATABASE() AND c.TABLE_NAME='RELATIONS' AND c.COLUMN_NAME='RELATION_TYPE'
        AND c.DATA_TYPE='int' AND k.CONSTRAINT_NAME='RELATIONS_chk_2' AND k.CONSTRAINT_TYPE='CHECK'`)
    check(original.length === 1, 503, '관계 설정 DB 이전 상태를 확인해 주세요.')
  }
  const [[company]] = await db.query('SELECT DEFAULT_TONE defaultTone FROM COMPANIES WHERE COMPANY_ID=?', [companyId])
  const [rows] = await db.query(
    'SELECT TARGET_ID targetId, RELATION_TYPE type FROM RELATIONS WHERE COMPANY_ID=? AND USER_ID=?' +
    (lock ? ' FOR UPDATE' : ''), [companyId, userId])
  const relations = {}, tones = {}
  for (const { targetId, type } of rows) {
    if (legacy) {
      const name = ['상사', '동료', '후배'][type]
      check(name, 503, '이전 관계 코드를 확인해 주세요.')
      relations[targetId] = name
      tones[targetId] = defaultTone(name, company.defaultTone)
      continue
    }
    const { relation, tone } = decode(type)
    relations[targetId] = relation
    tones[targetId] = tone
  }
  return { companyId, userId, legacy, relations, tones, defaultTone: company.defaultTone }
}

const isMap = value => value && typeof value === 'object' && !Array.isArray(value)

async function save(db, scope, { body }) {
  const { relations = {}, tones = {}, expected } = body
  const { companyId, userId } = scope
  const invalid = '관계와 말투 설정을 확인해 주세요.'
  check(isMap(body) && isMap(relations) && isMap(tones) && ('relations' in body || 'tones' in body), 422, invalid)
  if (body.companyId !== undefined || body.userId !== undefined) {
    check(body.companyId === companyId && body.userId === userId, 403, '로그인 계정이 변경됐어요.')
  }
  const ids = [...new Set([...Object.keys(relations), ...Object.keys(tones)])]
  check(ids.length <= 1000 && ids.every(id => /^[1-9]\d*$/.test(id) &&
    Number.isSafeInteger(Number(id)) && Number(id) !== userId), 422, invalid)
  const current = await read(db, scope, true)
  if (!ids.length) return current
  const [targets] = await db.query(
    'SELECT USER_ID FROM USERS WHERE COMPANY_ID=? AND IS_APPROVED=1 AND USER_ID IN (' +
    ids.map(() => '?').join(',') + ') FOR SHARE', [companyId, ...ids.map(Number)])
  check(targets.length === ids.length, 422, invalid)

  for (const id of ids) {
    const previous = current.relations[id]
    const previousTone = current.tones[id]
    if (expected !== undefined) {
      check(expected?.relations?.[id] === previous && expected?.tones?.[id] === previousTone,
        409, '다른 화면에서 설정이 변경됐어요. 새로고침해 주세요.')
    }
    const relation = Object.hasOwn(relations, id) ? relations[id] : previous
    const key = [companyId, userId, Number(id)]
    if (relation === null) {
      check(!Object.hasOwn(tones, id), 422, invalid)
      await db.query('DELETE FROM RELATIONS WHERE COMPANY_ID=? AND USER_ID=? AND TARGET_ID=?', key)
      delete current.relations[id]
      delete current.tones[id]
      continue
    }
    const fallback = encode(relation, previousTone) >= 0 ? previousTone : defaultTone(relation, current.defaultTone)
    const type = encode(relation, Object.hasOwn(tones, id) ? tones[id] : fallback)
    check(type >= 0, 422, invalid)
    if (previous) {
      await db.query('UPDATE RELATIONS SET RELATION_TYPE=? WHERE COMPANY_ID=? AND USER_ID=? AND TARGET_ID=?', [type, ...key])
    } else {
      await db.query('INSERT INTO RELATIONS (COMPANY_ID, USER_ID, TARGET_ID, RELATION_TYPE) VALUES (?,?,?,?)', [...key, type])
    }
    current.relations[id] = relation
    current.tones[id] = decode(type).tone
  }
  return current
}

module.exports = function registerRelations(app, pool, origin) {
  const handle = createHandler(pool, origin)
  app.get('/api/relations', handle((db, scope) => read(db, scope)))
  app.put('/api/relations', handle(save))
}
