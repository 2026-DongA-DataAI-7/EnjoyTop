const path = require('node:path')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const sharp = require('sharp')
const { check, createHandler } = require('../apiHandler')

const root = path.resolve(__dirname, '../profile-images')
const validKey = key => typeof key === 'string' && /^[a-f0-9-]{36}\.jpg$/.test(key)

async function discard(key) {
  if (!validKey(key)) return
  try { await fs.unlink(path.join(root, key)) }
  catch (err) { if (err.code !== 'ENOENT') console.error('프로필 파일 정리 실패', err.code) }
}

function field(value, limit) {
  check(typeof value === 'string' && value.trim().length <= limit, 400, '프로필 입력값을 확인해 주세요.')
  return value.trim() || null
}

async function jpeg(data) {
  const prefix = 'data:image/jpeg;base64,'
  check(typeof data === 'string' && data.startsWith(prefix), 400, '사진 형식을 확인해 주세요.')
  const image = sharp(Buffer.from(data.slice(prefix.length), 'base64'), { limitInputPixels: 256 * 256 })
  const info = await image.metadata().catch(() => null)
  check(info?.format === 'jpeg' && info.width === 256 && info.height === 256, 400, '프로필 사진을 다시 선택해 주세요.')
  const bytes = await image.jpeg({ quality: 90 }).toBuffer().catch(() => null)
  check(bytes, 400, '사진을 읽을 수 없습니다.')
  return bytes
}

async function save(db, { companyId, userId }, req, afterCommit, onRollback) {
  const displayName = field(req.body.displayName, 20)
  const contactEmail = field(req.body.contactEmail ?? '', 200)
  const statusText = field(req.body.statusText ?? '', 60)
  check(displayName, 400, '표시 이름을 입력해 주세요.')
  check(!contactEmail || /^[^\s@]+@[^\s@]+$/.test(contactEmail), 400, '이메일 형식을 확인해 주세요.')
  // photo 생략은 유지, null은 삭제, JPEG 데이터는 교체.
  const { photo } = req.body
  const bytes = photo == null ? null : await jpeg(photo)
  const [[row]] = await db.query(
    'SELECT PROFILE_IMAGE photoKey FROM USERS WHERE COMPANY_ID=? AND USER_ID=? AND IS_APPROVED=1 FOR UPDATE',
    [companyId, userId])
  check(row, 403, '승인된 계정으로 로그인해 주세요.')
  let photoKey = row.photoKey
  if (bytes) {
    photoKey = randomUUID() + '.jpg'
    await fs.mkdir(root, { recursive: true })
    await fs.writeFile(path.join(root, photoKey), bytes, { flag: 'wx' })
    onRollback(() => discard(photoKey))
  } else if (photo === null) photoKey = null
  await db.query(
    'UPDATE USERS SET DISPLAY_NAME=?, CONTACT_EMAIL=?, STATUS_MESSAGE=?, PROFILE_IMAGE=? WHERE COMPANY_ID=? AND USER_ID=?',
    [displayName, contactEmail, statusText, photoKey, companyId, userId])
  if (row.photoKey !== photoKey) afterCommit(() => discard(row.photoKey))
  afterCommit(() => req.app.locals.profileChanged(companyId))
  return { displayName, contactEmail, statusText, photoKey }
}

module.exports = (app, pool, origin) => {
  app.put('/api/profile', createHandler(pool, origin)(save))
  app.get('/api/profile/images/:key', async (req, res, next) => {
    const user = req.session?.user
    const { key } = req.params
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
    if (!user) return res.sendStatus(401)
    if (!validKey(key)) return res.sendStatus(404)
    const [[allowed]] = await pool.query(
      `SELECT 1 FROM USERS viewer JOIN USERS owner USING (COMPANY_ID)
       WHERE viewer.COMPANY_ID=? AND viewer.USER_ID=? AND viewer.IS_APPROVED=1
       AND owner.IS_APPROVED=1 AND owner.PROFILE_IMAGE=? LIMIT 1`,
      [user.companyId, user.userId, key])
    if (!allowed) return res.sendStatus(404)
    // sendFile의 파일 확인 결과를 사용하면 확인 직후 파일이 사라져도 같은 처리가 된다.
    return res.sendFile(key, { root, cacheControl: false }, error => {
      if (!error) return
      if (error.code !== 'ENOENT' || res.headersSent) return next(error)
      return res.sendFile(path.resolve(__dirname, '../assets/default-profile.svg'), { cacheControl: false })
    })
  })
}
