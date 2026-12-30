const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const express = require('express')
const sharp = require('sharp')
const register = require('./routes/profile')

test('프로필 HTTP 조회, 교체, 파일 유실, 접근 제한, 명시적 삭제', async t => {
  let photoKey = null
  const keys = new Set()
  const filename = key => path.join(__dirname, 'profile-images', key)
  const db = {
    async beginTransaction() {}, async commit() {}, async rollback() {}, release() {},
    async query(sql, args) {
      if (sql.includes('JOIN USERS owner')) {
        return [args[0] === 1 && args[2] === photoKey ? [{}] : []]
      }
      if (sql.startsWith('UPDATE USERS')) {
        photoKey = args[3]
        if (photoKey) keys.add(photoKey)
      }
      return [[{photoKey}]]
    },
  }
  const app = express()
  const errors = []
  app.locals.profileChanged = () => {}
  app.use(express.json())
  app.use((req, res, next) => {
    req.session = {user:{companyId:Number(req.headers.company || 1), userId:10}}
    next()
  })
  register(app, {query:db.query, getConnection:async () => db})
  app.use((error, req, res, next) => {
    errors.push(error.code)
    res.sendStatus(500)
  })
  const server = app.listen(0, '127.0.0.1')
  t.after(async () => {
    server.close()
    for (const key of keys) await fs.rm(filename(key), {force:true})
  })
  await new Promise(resolve => server.once('listening', resolve))
  const url = 'http://127.0.0.1:' + server.address().port + '/api/profile'
  const image = (key,company=1) => fetch(url + '/images/' + key, {headers:{company}})
  async function save(photo) {
    const response = await fetch(url, {method:'PUT', headers:{
      'content-type':'application/json','x-workfit-request':'1',
    }, body:JSON.stringify({displayName:'테스트',photo})})
    assert.equal(response.status,200)
    return (await response.json()).photoKey
  }
  assert.equal(await save(),null)
  const bytes = await sharp({create:{width:256,height:256,channels:3,background:'#6079bd'}}).jpeg().toBuffer()
  const photo = 'data:image/jpeg;base64,' + bytes.toString('base64')
  const first = await save(photo)
  const present = await image(first)
  assert.equal(present.status,200)
  assert.deepEqual(Buffer.from(await present.arrayBuffer()),await fs.readFile(filename(first)))
  const second = await save(photo)
  assert.notEqual(first,second)
  assert.equal((await image(second,2)).status,404)
  await fs.unlink(filename(second))
  const missing = await image(second)
  assert.equal(missing.status,200)
  assert.match(missing.headers.get('content-type'),/image\/svg/)
  assert.match(await missing.text(),/<svg/)
  assert.deepEqual(errors,[])
  assert.equal(await save(),second)
  assert.equal(await save(null),null)
  assert.equal((await image(second)).status,404)
  const third = await save(photo)
  assert.equal(await save(null),null)
  await assert.rejects(fs.stat(filename(third)),{code:'ENOENT'})
})
