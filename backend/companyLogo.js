const sharp = require('sharp')
const { check } = require('./apiHandler')

// 화면에서 이 크기 안으로 줄여 보낸다. frontend/src/data/companyLogos.js와 같은 값이다.
const maxWidth = 480
const maxHeight = 128
const prefix = 'data:image/png;base64,'

async function png(data) {
  check(typeof data === 'string' && data.startsWith(prefix), 400, '로고 형식을 확인해 주세요.')
  const image = sharp(Buffer.from(data.slice(prefix.length), 'base64'), { limitInputPixels: maxWidth * maxHeight })
  const info = await image.metadata().catch(() => null)
  check(info?.format === 'png' && info.width <= maxWidth && info.height <= maxHeight, 400, '로고를 다시 선택해 주세요.')
  const bytes = await image.png().toBuffer().catch(() => null)
  check(bytes, 400, '로고를 읽을 수 없어요.')
  return bytes
}

// 올린 로고가 없으면 null을 보내고, 화면은 기본 로고를 보여준다.
async function readLogo(db, { companyId }) {
  const [[row]] = await db.query('SELECT IMAGE image FROM COMPANY_LOGOS WHERE COMPANY_ID=?', [companyId])
  return { logo: row ? prefix + row.image.toString('base64') : null }
}

// logo가 null이면 올린 로고를 지운다.
async function saveLogo(db, { companyId }, req, afterCommit) {
  const { logo } = req.body
  const bytes = logo === null ? null : await png(logo)
  if (bytes) {
    await db.query('REPLACE INTO COMPANY_LOGOS (COMPANY_ID, IMAGE) VALUES (?, ?)', [companyId, bytes])
  } else {
    await db.query('DELETE FROM COMPANY_LOGOS WHERE COMPANY_ID=?', [companyId])
  }
  afterCommit(() => req.app.locals.logoChanged(companyId))
  return { logo: bytes && prefix + bytes.toString('base64') }
}

module.exports = { readLogo, saveLogo }
