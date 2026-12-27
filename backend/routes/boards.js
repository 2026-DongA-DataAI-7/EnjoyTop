const { createHash } = require('node:crypto')

// BOARDS.BOARD_TYPE 값. 1은 상단 고정이 가능한 공지용으로 비워 둔다.
const sectionTypes = { board: 0, celebrations: 2, condolences: 3 }
// DB가 아직 2와 3을 허용하지 않아 글쓰기를 막아 둔다. DB를 바꾸면 여기에 추가한다.
const writableTypes = [0]

class BoardError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
function check(ok, status, message) {
  if (!ok) throw new BoardError(status, message)
}
const missing = '이미 삭제된 글이에요. 목록을 다시 열어 주세요.'

function readText(value, limit, label) {
  const text = typeof value === 'string' ? value.trim() : ''
  check(text && text.length <= limit, 422, `${label} 1~${limit.toLocaleString()}자로 입력해 주세요.`)
  return text
}

function readId(value) {
  const id = Number(value)
  check(Number.isSafeInteger(id) && id > 0, 404, missing)
  return id
}

// 다른 창에서 먼저 수정했는지 비교하는 값. 테이블에 버전 칸이 없어 글 내용으로 만든다.
const versionOf = (title, content) => createHash('sha256').update(JSON.stringify([title, content])).digest('hex')

// 글과 댓글을 화면에서 쓰는 모양으로 읽는다. id가 없으면 목록 전체를 읽는다.
async function readPosts(db, { companyId, userId, type }, id) {
  const [posts] = await db.query(
    `SELECT b.BOARD_ID id, b.TITLE title, b.CONTENT content, b.USER_ID authorId, u.NAME authorName,
            b.CREATED_AT createdAt, b.EDITED_AT updatedAt
       FROM BOARDS b JOIN USERS u ON u.COMPANY_ID=b.COMPANY_ID AND u.USER_ID=b.USER_ID
      WHERE b.COMPANY_ID=? AND b.BOARD_TYPE=? AND b.STATUS<>2 ${id ? 'AND b.BOARD_ID=?' : ''}
      ORDER BY b.BOARD_ID DESC`, [companyId, type, ...(id ? [id] : [])])
  if (!posts.length) return posts
  const [comments] = await db.query(
    `SELECT c.COMMENT_ID id, c.BOARD_ID boardId, c.CONTENT content, c.USER_ID authorId, u.NAME authorName,
            c.CREATED_AT createdAt, c.EDITED_AT updatedAt
       FROM BOARD_COMMENTS c JOIN USERS u ON u.COMPANY_ID=c.COMPANY_ID AND u.USER_ID=c.USER_ID
      WHERE c.COMPANY_ID=? AND c.BOARD_ID IN (?) AND c.STATUS<>2
      ORDER BY c.COMMENT_ID`, [companyId, posts.map(post => post.id)])
  const byId = new Map()
  for (const post of posts) {
    post.canManage = post.authorId === userId
    post.version = versionOf(post.title, post.content)
    post.comments = []
    byId.set(post.id, post)
  }
  for (const { boardId, ...comment } of comments) {
    byId.get(boardId).comments.push({ ...comment, canManage: comment.authorId === userId })
  }
  return posts
}

async function readPost(db, scope, id) {
  const [post] = await readPosts(db, scope, id)
  check(post, 404, missing)
  return post
}

// 수정과 삭제가 겹치지 않도록 글을 잠그고 확인한다.
async function lockPost(db, { companyId, type }, id) {
  const [[post]] = await db.query(
    `SELECT USER_ID authorId, TITLE title, CONTENT content FROM BOARDS
      WHERE COMPANY_ID=? AND BOARD_TYPE=? AND BOARD_ID=? AND STATUS<>2 FOR UPDATE`, [companyId, type, id])
  check(post, 404, missing)
  return post
}

async function lockOwnPost(db, scope, id, version) {
  const post = await lockPost(db, scope, id)
  check(post.authorId === scope.userId, 403, '작성자만 변경할 수 있어요.')
  check(version === versionOf(post.title, post.content), 409, '다른 창에서 수정한 글이에요. 목록에서 다시 열어 주세요.')
}

const list = (db, scope) => readPosts(db, scope)
const read = (db, scope, req) => readPost(db, scope, readId(req.params.id))

async function create(db, scope, { body }) {
  check(writableTypes.includes(scope.type), 503, '아직 준비 중인 게시판이에요.')
  const values = [readText(body.title, 120, '제목은'), readText(body.content, 5000, '내용은')]
  const [result] = await db.query(
    'INSERT INTO BOARDS (COMPANY_ID, USER_ID, BOARD_TYPE, TITLE, CONTENT) VALUES (?,?,?,?,?)',
    [scope.companyId, scope.userId, scope.type, ...values])
  return readPost(db, scope, result.insertId)
}

async function update(db, scope, { params, body }) {
  const id = readId(params.id)
  const values = [readText(body.title, 120, '제목은'), readText(body.content, 5000, '내용은')]
  await lockOwnPost(db, scope, id, body.version)
  await db.query(
    `UPDATE BOARDS SET TITLE=?, CONTENT=?, STATUS=1, EDITED_AT=GREATEST(NOW(), CREATED_AT)
      WHERE COMPANY_ID=? AND BOARD_ID=?`, [...values, scope.companyId, id])
  return readPost(db, scope, id)
}

async function remove(db, scope, { params, body }) {
  const id = readId(params.id)
  await lockOwnPost(db, scope, id, body.version)
  await db.query(
    `UPDATE BOARDS SET STATUS=2, DELETED_AT=GREATEST(NOW(), CREATED_AT)
      WHERE COMPANY_ID=? AND BOARD_ID=?`, [scope.companyId, id])
}

async function addComment(db, scope, { params, body }) {
  const id = readId(params.id)
  const content = readText(body.content, 500, '댓글은')
  await lockPost(db, scope, id)
  await db.query('INSERT INTO BOARD_COMMENTS (COMPANY_ID, BOARD_ID, USER_ID, CONTENT) VALUES (?,?,?,?)',
    [scope.companyId, id, scope.userId, content])
  return readPost(db, scope, id)
}

async function changeComment(db, scope, { params, body, method }) {
  const id = readId(params.id)
  const content = method === 'DELETE' ? null : readText(body.content, 500, '댓글은')
  await lockPost(db, scope, id)
  const [result] = await db.query(
    `UPDATE BOARD_COMMENTS
        SET ${content === null
          ? 'STATUS=2, DELETED_AT=GREATEST(NOW(), CREATED_AT)'
          : 'STATUS=1, CONTENT=?, EDITED_AT=GREATEST(NOW(), CREATED_AT)'}
      WHERE COMPANY_ID=? AND BOARD_ID=? AND COMMENT_ID=? AND USER_ID=? AND STATUS<>2`,
    [...(content === null ? [] : [content]), scope.companyId, id, readId(params.commentId), scope.userId])
  check(result.affectedRows, 403, '본인이 작성한 댓글만 변경할 수 있어요.')
  return readPost(db, scope, id)
}

module.exports = function registerBoards(app, pool, origin) {
  const handle = (operation) => async (req, res) => {
    res.set('Cache-Control', 'private, no-store')
    let db
    try {
      const user = req.session?.user
      check(user, 401, '다시 로그인해 주세요.')
      // 다른 사이트가 로그인 쿠키를 이용해 글을 쓰지 못하게 막는다.
      check(!req.headers.origin || req.headers.origin === origin, 403, '접속 주소를 확인해 주세요.')
      check(req.method === 'GET' || req.headers['x-workfit-board'] === '1', 403, '잘못된 요청이에요.')
      check(Object.hasOwn(sectionTypes, req.params.section), 404, '없는 게시판이에요.')
      req.body ??= {}
      const scope = { companyId: user.companyId, userId: user.userId, type: sectionTypes[req.params.section] }

      db = await pool.getConnection()
      await db.beginTransaction()
      const [[member]] = await db.query(
        'SELECT 1 FROM USERS WHERE COMPANY_ID=? AND USER_ID=? AND IS_APPROVED=1', [scope.companyId, scope.userId])
      check(member, 403, '승인된 계정으로 로그인해 주세요.')
      const result = await operation(db, scope, req)
      await db.commit()
      if (result === undefined) res.sendStatus(204)
      else res.json(result)
    } catch (error) {
      await db?.rollback().catch(() => {})
      if (!(error instanceof BoardError)) console.error('게시판 오류', error)
      res.status(error instanceof BoardError ? error.status : 500)
        .json({ message: error instanceof BoardError ? error.message : '게시판을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' })
    } finally {
      db?.release()
    }
  }

  const base = '/api/boards/:section'
  app.get(base, handle(list))
  app.post(base, handle(create))
  app.get(base + '/:id', handle(read))
  app.put(base + '/:id', handle(update))
  app.delete(base + '/:id', handle(remove))
  app.post(base + '/:id/comments', handle(addComment))
  app.put(base + '/:id/comments/:commentId', handle(changeComment))
  app.delete(base + '/:id/comments/:commentId', handle(changeComment))
}
