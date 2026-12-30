const test = require('node:test')
const assert = require('node:assert/strict')
const { DatabaseSync } = require('node:sqlite')
const { decode } = require('./relationCodec')
const register = require('./routes/relations')
const registerAI = require('./routes/ai')

const user = { companyId: 1, userId: 10 }
const pairs = [
  ['상사','평이한 말','해요체'], ['상사','높임말','합니다체'],
  ['동료','반말','해체'], ['동료','평이한 말','해요체'], ['동료','높임말','합니다체'],
  ['후배','반말','해체'], ['후배','평이한 말','해요체'], ['후배','높임말','합니다체'],
]

function fixture(t) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  sql.exec(`
    CREATE TABLE USERS(COMPANY_ID,USER_ID INTEGER,IS_APPROVED);
    INSERT INTO USERS VALUES (1,10,1),(1,20,1),(1,21,1),(1,22,0),(2,30,1);
    CREATE TABLE COMPANIES(COMPANY_ID,DEFAULT_TONE);
    INSERT INTO COMPANIES VALUES (1,'해요체');
    CREATE TABLE RELATIONS(COMPANY_ID,USER_ID,TARGET_ID INTEGER,RELATION_TYPE INTEGER NOT NULL
      CHECK(RELATION_TYPE BETWEEN 0 AND 7), UNIQUE(USER_ID,TARGET_ID));`)
  const db = {
    async beginTransaction() { sql.exec('BEGIN') },
    async commit() { sql.exec('COMMIT') },
    async rollback() { sql.exec('ROLLBACK') },
    release() {},
    async query(statement, args = []) {
      if (statement.includes('TABLE_CONSTRAINTS')) return [db.original ? [{}] : []]
      if (statement.includes('information_schema')) return [db.ready ? [{}] : []]
      const query = sql.prepare(statement.replace(/ FOR (UPDATE|SHARE)$/, ''))
      return [query.all(...args)]
    },
    ready: true,
  }
  const handlers = {}
  register({ get: (_, h) => { handlers.GET = h }, put: (_, h) => { handlers.PUT = h } },
    { getConnection: async () => db })
  async function call(body, status = 200) {
    const method = body ? 'PUT' : 'GET'
    let actual = 200, response
    await handlers[method]({ session: { user }, method, body, headers: { 'x-workfit-request': '1' } },
      { set() {}, status(n) { actual = n; return this }, json(value) { response = value } })
    assert.equal(actual, status, JSON.stringify(response))
    return response
  }
  return { call, db, sql, code: () => sql.prepare('SELECT RELATION_TYPE FROM RELATIONS WHERE TARGET_ID=20').get()?.RELATION_TYPE }
}

for (const [code, [name, style, tone]] of pairs.entries()) {
  test(code + ' ' + name + ' ' + style + ' 저장, 조회 및 AI 전달', async t => {
    const f = fixture(t)
    await f.call({ relations: {20:name}, tones: {20:style} })
    assert.equal(f.code(), code)
    const saved = await f.call()
    assert.equal(saved.relations[20], name)
    assert.equal(saved.tones[20], style)
    const sent = await ai(t, code, name, style)
    assert.equal(sent.relation, name)
    assert.equal(sent.tone, tone)
    assert.equal('level' in sent, false)
  })
}

test('회사 기본값, 말투만 변경, 관계만 변경, 상사 반말 제한 및 해제', async t => {
  const { call, code, sql } = fixture(t)
  await call({ relations: {20:'동료'} })
  assert.equal(code(), 3)
  await call({ tones: {20:'반말'} })
  assert.equal(code(), 2)
  await call({ relations: {20:'후배'} })
  assert.equal(code(), 5)
  await call({ relations: {20:'상사'} })
  assert.equal(code(), 1)
  await call({ tones: {20:'평이한 말'} })
  assert.equal(code(), 0)
  await call({ relations: {20:null} })
  assert.equal(code(), undefined)
  assert.deepEqual((await call()).tones, {})
  await call({ tones: {20:'높임말'} }, 422)
  sql.exec("UPDATE COMPANIES SET DEFAULT_TONE='합쇼체'")
  await call({ relations: {20:'후배'} })
  assert.equal(code(), 7)
})

test('범위, 잘못된 조합, 다른 회사, 미승인, 본인, 계정 변경, 롤백 및 구 스키마', async t => {
  const { call, code, db } = fixture(t)
  for (const n of [-1,8,null,0.5,'0']) assert.throws(() => decode(n))
  for (const id of [10,22,30]) await call({ relations:{[id]:'동료'} }, 422)
  await call({ relations:{20:'동료'}, ...user, userId:21 }, 403)
  await call({ relations:{20:8} }, 422)
  await call({ relations:{20:'후배',21:'상사'}, tones:{21:'반말'} }, 422)
  assert.equal(code(), undefined)
  db.ready = false
  await call(undefined, 503)
  await call({ relations:{20:'동료'} }, 503)
})

async function ai(t, relationType, relation, style, expected = 200) {
  let handler, sent, status = 200
  registerAI({ post(path, fn) { if (path === '/api/ai/recommend') handler = fn } },
    { query: async () => [[{relationType}]] })
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    sent = JSON.parse(options.body)
    return { ok:true, json:async () => ({ ...sent, suggestions:[] }) }
  })
  await handler({ session:{user}, headers:{}, is:() => true, body:{
    roomId:1, membershipId:1, text:'안녕하세요', relation, tone:style, draft:'a'.repeat(32), revision:2,
  } }, { set(){}, once(){}, off(){}, status(n){ status=n; return this }, json(){} })
  assert.equal(status, expected)
  return sent
}

test('단체방/미설정은 동료 존댓말', async t => {
  assert.equal((await ai(t,null,'동료','평이한 말')).tone, '해요체')
})
test('단체방/미설정 반말 거부', async t => assert.equal(await ai(t,null,'동료','반말',422), undefined))
test('DB와 다른 AI 요청 거부', async t => assert.equal(await ai(t,0,'상사','높임말',422), undefined))

test('이전 실패 시 원본 보존, 성공 후 제거, 재접속 시 중복 이전 방지', async t => {
  const { migrateTones } = await import('../frontend/src/api/legacyTones.js')
  const { call, code } = fixture(t)
  const data = await call({relations:{20:'상사'}})
  const raw = JSON.stringify({20:'부드럽게'})
  const storage = new Map([['workfit.tones.v1.1.10',raw]])
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
    getItem:key => storage.get(key), removeItem:key => storage.delete(key), setItem:(key,val) => storage.set(key,val),
  } })
  t.after(() => {
    if (original) Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  })
  await migrateTones(data, async () => { throw new Error('offline') }, () => true)
  assert.equal(storage.get('workfit.tones.v1.1.10'),raw)
  await migrateTones(data, (tones,expected) => call({tones,expected}), () => true)
  assert.equal(code(),0)
  assert.equal(storage.size,0)
  let attempts = 0
  await migrateTones(await call(), () => attempts++)
  assert.equal(attempts,0)
  await call({tones:{20:'높임말'},expected:data},409)
  const key = 'workfit.tones.v1.1.10'
  storage.set(key, JSON.stringify({20:'높임말',21:'반말'}))
  await migrateTones(await call(), () => attempts++, () => false)
  const updated = await call({relations:{21:'동료'}})
  await migrateTones(updated, () => attempts++, () => true)
  assert.equal(attempts,0)
  assert.equal(code(),0)
  assert.ok(storage.has(key))
})

test('웹 말투 선택지와 표시 문구가 8개 코드 및 AI 문체와 일치', async () => {
  const { toneOptions, resolveTone, toneLabel } = await import('../frontend/src/data/tones.js')
  for (const name of ['상사','동료','후배']) {
    const choices = pairs.filter(([relation]) => relation === name)
    assert.deepEqual(toneOptions(name), choices.map(([,tone]) => tone))
    for (const [,tone,style] of choices) {
      assert.equal(resolveTone(name,tone,'해요체'),tone)
      assert.equal(toneLabel(tone),tone + ' (' + style + ')')
    }
  }
  assert.equal(resolveTone('상사','반말','해요체'),'높임말')
  assert.equal(resolveTone(null,null,'합쇼체'),'높임말')
  assert.equal(resolveTone(null,null,'해요체'),'평이한 말')
})

test('이전 전에는 구 코드 0~2를 조회만 허용하고 저장은 차단', async t => {
  const { call, sql, db } = fixture(t)
  db.ready = false
  db.original = true
  sql.exec('INSERT INTO RELATIONS VALUES (1,10,20,0),(1,10,21,1),(1,10,22,2)')
  const data = await call()
  assert.equal(data.legacy, true)
  assert.deepEqual(data.relations, {20:'상사',21:'동료',22:'후배'})
  assert.equal(data.tones[20],'높임말')
  await call({relations:{20:null}},503)
})
