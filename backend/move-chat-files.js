// 예전에 이 PC의 chat-files 폴더에 저장된 첨부파일을 DB로 옮긴다. 여러 번 실행해도 되고, 원본 파일은 지우지 않는다.
// 사용법: node move-chat-files.js
const fs = require('node:fs/promises')
const path = require('node:path')
const pool = require('./config/database')

async function main() {
  const [rows] = await pool.query(
    `SELECT a.ATTACHMENT_ID id, a.ATTACHMENT_SERVER_NAME fileKey, a.ATTACHMENT_SIZE size FROM ATTACHMENTS a
       LEFT JOIN ATTACHMENT_FILES f USING (ATTACHMENT_ID)
      WHERE a.MESSAGE_ID IS NOT NULL AND f.ATTACHMENT_ID IS NULL`)
  let moved = 0
  for (const { id, fileKey, size } of rows) {
    if (!/^[a-f0-9-]{36}$/.test(fileKey)) continue
    const bytes = await fs.readFile(path.join(__dirname, 'chat-files', fileKey)).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (bytes?.length !== size) continue
    await pool.query('INSERT IGNORE INTO ATTACHMENT_FILES (ATTACHMENT_ID, FILE_DATA) VALUES (?, ?)', [id, bytes])
    moved++
  }
  console.log(`DB로 옮긴 파일 ${moved}개, 이 PC에 없는 파일 ${rows.length - moved}개`)
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
}).finally(() => pool.end())
