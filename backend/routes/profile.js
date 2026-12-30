const { randomUUID } = require('node:crypto')
const sharp = require('sharp')
const { check, createHandler } = require('../apiHandler')

const validKey = key => typeof key === 'string' && /^[a-f0-9-]{36}\.jpg$/.test(key)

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

async function save(db, { companyId, userId }, req, afterCommit) {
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
    // 사진은 모든 PC에서 볼 수 있게 DB에 저장한다. 키는 사진이 바뀔 때마다 새로 만든다.
    await db.query('REPLACE INTO PROFILE_PHOTOS (COMPANY_ID, USER_ID, PHOTO_KEY, IMAGE) VALUES (?, ?, ?, ?)',
      [companyId, userId, photoKey, bytes])
  } else if (photo === null) {
    photoKey = null
    await db.query('DELETE FROM PROFILE_PHOTOS WHERE COMPANY_ID=? AND USER_ID=?', [companyId, userId])
  }
  await db.query(
    'UPDATE USERS SET DISPLAY_NAME=?, CONTACT_EMAIL=?, STATUS_MESSAGE=?, PROFILE_IMAGE=? WHERE COMPANY_ID=? AND USER_ID=?',
    [displayName, contactEmail, statusText, photoKey, companyId, userId])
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
    const [[photo]] = await pool.query(
      `SELECT p.IMAGE image FROM USERS viewer JOIN USERS owner USING (COMPANY_ID)
       LEFT JOIN PROFILE_PHOTOS p ON p.COMPANY_ID=owner.COMPANY_ID AND p.USER_ID=owner.USER_ID AND p.PHOTO_KEY=owner.PROFILE_IMAGE
       WHERE viewer.COMPANY_ID=? AND viewer.USER_ID=? AND viewer.IS_APPROVED=1
       AND owner.IS_APPROVED=1 AND owner.PROFILE_IMAGE=? LIMIT 1`,
      [user.companyId, user.userId, key])
    if (!photo) return res.sendStatus(404)
    if (!photo.image) return res.sendFile(require('node:path').resolve(__dirname, '../assets/default-profile.svg'), { cacheControl: false })
    return res.type('jpeg').send(photo.image)
  })
}
