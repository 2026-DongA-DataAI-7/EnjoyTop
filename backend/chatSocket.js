const { Server } = require('socket.io')
const fs = require('node:fs/promises')
const { ChatError, check, directory, listRooms, openDirect, lockRoom, invite, changeMember, changeNotice } = require('./chatRooms')
const { history, writeMessage, download } = require('./chatMessages')
const { unreadCounts, markRead } = require('./readReceipts')

const userChannel = (companyId, userId) => 'user:' + companyId + ':' + userId
const sessionChannel = id => 'session:' + id

async function execute(db, user, event, data, created) {
  if (event === 'chat:sync') {
    const people = await directory(db, user)
    const rooms = await listRooms(db, user, people)
    return { people, rooms, ...await history(db, user) }
  }
  if (event === 'chat:counts') return { counts: await unreadCounts(db, user, data.roomId) }
  if (event === 'room:open') return openDirect(db, user, data)
  const room = await lockRoom(db, user, data.roomId)
  if (event === 'chat:read') return markRead(db, user, room, data)
  if (event === 'room:invite') return invite(db, user, room, data)
  if (event === 'room:member') return changeMember(db, user, room, data)
  if (event === 'room:notice') return changeNotice(db, user, room, data)
  if (event === 'chat:history') return history(db, user, data)
  return writeMessage(db, user, room, data, created)
}

async function transact(pool, user, event, data) {
  const db = await pool.getConnection()
  const created = []
  try {
    await db.beginTransaction()
    const result = await execute(db, user, event, data, created)
    await db.commit()
    return result
  } catch (error) {
    await db.rollback()
    await Promise.allSettled(created.map(file => fs.unlink(file)))
    throw error
  } finally {
    db.release()
  }
}

function attachChat(server, app, session, pool, origin) {
  const io = new Server(server, {
    cors: { origin, credentials: true },
    allowRequest: (req, done) => done(null, !req.headers.origin || req.headers.origin === origin),
    maxHttpBufferSize: 8 * 1024 * 1024,
    serveClient: false,
  })
  app.get('/chat/files/:id', download(pool))
  app.locals.profileChanged = companyId => io.to('company:' + companyId).emit('profile:changed')
  app.locals.logoChanged = companyId => io.to('company:' + companyId).emit('logo:changed')
  app.locals.signupChanged = (companyId, approved) => {
    io.to('admins:' + companyId).emit('signup:changed')
    if (approved) app.locals.profileChanged(companyId)
  }
  app.locals.scheduleChanged = (companyId, ids) => {
    io.to(ids.map(id => userChannel(companyId, id))).emit('schedule:changed', ids.length > 1)
  }
  app.locals.disconnectSession = id => io.in(sessionChannel(id)).disconnectSockets(true)
  io.engine.use((req, res, next) => req._query.sid ? next() : session(req, res, next))
  io.use((socket, next) => {
    const user = socket.request.session?.user
    const { userId, companyId } = socket.handshake.auth
    if (!user || user.userId !== userId || user.companyId !== companyId) return next(new Error('SESSION_EXPIRED'))
    next()
  })
  io.on('connection', socket => {
    const req = socket.request
    const user = req.session.user
    socket.join([userChannel(user.companyId, user.userId), sessionChannel(req.sessionID), 'company:' + user.companyId])
    if (user.isAdmin) socket.join('admins:' + user.companyId)
    const expires = setTimeout(() => socket.disconnect(true), req.session.cookie.maxAge)
    socket.on('disconnect', () => clearTimeout(expires))

    for (const event of ['chat:sync', 'chat:history', 'chat:read', 'chat:counts', 'room:open', 'room:invite', 'room:member', 'room:notice', 'chat:message']) {
      socket.on(event, async (data, ack) => {
        if (typeof ack !== 'function') return
        try {
          check(data && typeof data === 'object', '잘못된 요청입니다.')
          const { recipients, ...result } = await transact(pool, user, event, data)
          // 커밋된 데이터만 전달한다. 전송 대상은 DB에서 조회한 참여자로 제한한다.
          if (recipients?.length) {
            const channels = recipients.map(id => userChannel(user.companyId, id))
            if (result.receipt) io.to(channels).emit('chat:read', result)
            else if (result.message) io.to(channels).emit('message:changed', result)
            else io.to(channels).emit('rooms:changed', result.roomId)
          }
          ack({ ok: true, ...result })
        } catch (error) {
          if (!(error instanceof ChatError)) console.error('chat', event, error.code || error.message)
          ack({ ok: false, error: error instanceof ChatError ? error.message : '채팅 처리에 실패했습니다. 다시 시도해 주세요.' })
        }
      })
    }
  })
  return io
}

module.exports = attachChat
