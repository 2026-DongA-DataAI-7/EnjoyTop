// 모든 변경은 호출자가 시작한 트랜잭션 안에서 실행한다.
class ChatError extends Error {}
function check(ok, message = '채팅방 접근 권한이 없습니다.') {
  if (!ok) throw new ChatError(message)
}
const validId = id => Number.isSafeInteger(id) && id > 0

async function directory(db, { companyId, userId }) {
  const [people] = await db.query(
    `SELECT u.USER_ID id, COALESCE(u.DISPLAY_NAME,u.NAME) name, u.NAME realName,
            u.DISPLAY_NAME displayName, u.STATUS_MESSAGE statusText, u.CONTACT_EMAIL contactEmail,
            u.PROFILE_IMAGE photoKey, u.LOGIN_ID loginId, u.EMAIL email,
            co.COMPANY_NAME company, co.DEFAULT_TONE defaultTone,
            u.DEPARTMENT_ID departmentId, d.DEPARTMENT_NAME department,
            u.POSITION_ID positionId, p.POSITION_NAME position
       FROM USERS u
       JOIN COMPANIES co USING (COMPANY_ID)
       JOIN DEPARTMENTS d USING (COMPANY_ID, DEPARTMENT_ID)
       JOIN POSITIONS p USING (COMPANY_ID, DEPARTMENT_ID, POSITION_ID)
      WHERE u.COMPANY_ID=? AND u.IS_APPROVED=1 ORDER BY u.NAME, u.USER_ID`, [companyId])
  check(people.some(person => person.id === userId), '승인된 계정으로 로그인해 주세요.')
  return people
}

async function listRooms(db, { companyId, userId }, people) {
  const [rows] = await db.query(
    `SELECT r.ROOM_ID id, r.ROOM_TYPE kind, r.ROOM_NAME name, r.ROOM_MAX maxMembers,
            r.ROOM_OWNER_ID ownerId, r.NOTICE notice, m.USER_ID userId, m.RM_PERMISSION rmPermission,
            COALESCE(u.DISPLAY_NAME,u.NAME) memberName, m.OUT_TIME leftAt, mine.CHAT_MEMBER_ID membershipId,
            m.CHAT_MEMBER_ID memberId, m.IN_TIME joinedAt, m.LAST_READ_MESSAGE_ID readId, u.IS_APPROVED approved
       FROM CHAT_MEMBERS mine
       JOIN CHAT_ROOMS r USING (COMPANY_ID, ROOM_ID)
       JOIN CHAT_MEMBERS m USING (COMPANY_ID, ROOM_ID)
       JOIN USERS u ON u.COMPANY_ID=m.COMPANY_ID AND u.USER_ID=m.USER_ID
      WHERE mine.COMPANY_ID=? AND mine.USER_ID=? AND mine.OUT_TIME IS NULL
        AND r.ROOM_DTIME IS NULL AND (m.OUT_TIME IS NULL OR r.ROOM_TYPE=0)
      ORDER BY r.ROOM_ID DESC, m.CHAT_MEMBER_ID`, [companyId, userId])
  const rooms = new Map()
  for (const row of rows) {
    const { id, name, maxMembers, ownerId, notice, membershipId } = row
    if (!rooms.has(id)) {
      rooms.set(id, { id, name, maxMembers, ownerId, notice, membershipId,
        type: row.kind ? 'group' : 'direct', members: [] })
    }
    const room = rooms.get(id)
    if (!row.leftAt) room.members.push({
      userId: row.userId, name: row.memberName, rmPermission: !!row.rmPermission,
      membershipId: row.memberId, joinedAt: row.joinedAt, readId: row.readId, approved: !!row.approved,
    })
    if (!row.kind && row.userId !== userId) {
      const person = people.find(p => p.id === row.userId)
      room.employee = person || { id: row.userId, name: row.memberName, department: '', position: '' }
      room.closed = !!row.leftAt || !person
    }
  }
  return [...rooms.values()].filter(r => r.type === 'group' || r.employee)
}

async function openDirect(db, { companyId, userId }, { targetId }) {
  check(validId(targetId) && targetId !== userId, '대화 상대를 선택해 주세요.')
  // 두 사용자가 동시에 대화를 열어도 같은 방을 반환하도록 먼저 같은 순서로 잠근다.
  const ids = [userId, targetId].sort((a, b) => a - b)
  const [users] = await db.query(
    'SELECT USER_ID FROM USERS WHERE COMPANY_ID=? AND USER_ID IN (?) AND IS_APPROVED=1 ORDER BY USER_ID FOR UPDATE',
    [companyId, ids])
  check(users.length === 2, '같은 회사의 승인된 직원만 선택할 수 있습니다.')
  const [existing] = await db.query(
    `SELECT r.ROOM_ID id FROM CHAT_ROOMS r JOIN CHAT_MEMBERS m USING (COMPANY_ID, ROOM_ID)
      WHERE r.COMPANY_ID=? AND r.ROOM_TYPE=0 AND r.ROOM_DTIME IS NULL
        AND m.USER_ID IN (?) AND m.OUT_TIME IS NULL
      GROUP BY r.ROOM_ID HAVING COUNT(*)=2 LIMIT 1`, [companyId, ids])
  if (existing.length) return { roomId: existing[0].id, recipients: [userId] }
  const [result] = await db.query(
    'INSERT INTO CHAT_ROOMS (COMPANY_ID, ROOM_TYPE, ROOM_MAX) VALUES (?,0,2)', [companyId])
  const roomId = result.insertId
  // 방을 만든 사람은 RM_PERMISSION을 1로 시작한다.
  await db.query('INSERT INTO CHAT_MEMBERS (COMPANY_ID, ROOM_ID, USER_ID, RM_PERMISSION) VALUES ?',
    [ids.map(id => [companyId, roomId, id, id === userId])])
  return { roomId, recipients: ids }
}

async function lockRoom(db, { companyId, userId }, roomId) {
  check(validId(roomId))
  const [[room]] = await db.query(
    `SELECT ROOM_TYPE kind, ROOM_OWNER_ID ownerId, ROOM_MAX maxMembers, ROOM_NAME name
       FROM CHAT_ROOMS WHERE COMPANY_ID=? AND ROOM_ID=? AND ROOM_DTIME IS NULL FOR UPDATE`,
    [companyId, roomId])
  check(room)
  const [members] = await db.query(
    `SELECT m.USER_ID id, m.RM_PERMISSION manager, u.NAME name, u.IS_APPROVED approved
       FROM CHAT_MEMBERS m JOIN USERS u USING (COMPANY_ID, USER_ID)
      WHERE m.COMPANY_ID=? AND m.ROOM_ID=? AND m.OUT_TIME IS NULL`, [companyId, roomId])
  const self = members.find(m => m.id === userId)
  check(self?.approved)
  return { ...room, members, self, owner: room.ownerId === userId }
}

async function setOnlyManager(db, companyId, roomId, managerId, userIds) {
  await db.query(
    `UPDATE CHAT_MEMBERS SET RM_PERMISSION=(USER_ID=?)
      WHERE COMPANY_ID=? AND ROOM_ID=? AND USER_ID IN (?) AND OUT_TIME IS NULL`,
    [managerId, companyId, roomId, userIds])
}

async function invite(db, { companyId, userId }, room, { roomId, ids, maxMembers }) {
  check(!room.kind || room.owner || room.self.manager, '초대 권한이 없습니다.')
  check(Array.isArray(ids) && ids.every(validId) && new Set(ids).size === ids.length)
  const current = room.members.map(m => m.id)
  check(ids.every(id => !current.includes(id)), '이미 참여 중인 직원이 있습니다.')
  check(room.kind || (current.length === 2 && ids.length > 0), '종료된 대화입니다.')
  check(Number.isSafeInteger(maxMembers) && maxMembers <= 2147483647 &&
    maxMembers >= Math.max(3, current.length + ids.length), '최대 인원을 확인해 주세요.')
  check(!room.kind || room.owner || room.maxMembers === maxMembers, '방장만 인원을 변경할 수 있습니다.')
  if (ids.length) {
    const [users] = await db.query(
      'SELECT USER_ID FROM USERS WHERE COMPANY_ID=? AND USER_ID IN (?) AND IS_APPROVED=1', [companyId, ids])
    check(users.length === ids.length, '같은 회사의 승인된 직원만 초대할 수 있습니다.')
  }
  // 방을 복제하지 않는다. 기존 참여자의 입장 시각과 모든 메시지의 ROOM_ID를 유지한다.
  await db.query(
    `UPDATE CHAT_ROOMS SET ROOM_TYPE=1, ROOM_NAME=?, ROOM_OWNER_ID=?, ROOM_MAX=?
      WHERE COMPANY_ID=? AND ROOM_ID=?`,
    [room.name ?? room.self.name + '님의 단체방', room.ownerId ?? userId, maxMembers, companyId, roomId])
  // 1:1 방이 단체방으로 바뀌면 단체방을 만든 사람만 권한을 갖는다.
  if (!room.kind) await setOnlyManager(db, companyId, roomId, userId, current)
  if (ids.length) {
    // DATETIME 정밀도가 초 단위이므로 직전 메시지와 입장 시각이 겹치지 않게 한다.
    const [[{ joined }]] = await db.query(
      `SELECT GREATEST(NOW(), COALESCE(MAX(SENT_AT) + INTERVAL 1 SECOND, NOW())) joined
         FROM MESSAGES WHERE COMPANY_ID=? AND ROOM_ID=?`, [companyId, roomId])
    await db.query('INSERT INTO CHAT_MEMBERS (COMPANY_ID, ROOM_ID, USER_ID, IN_TIME) VALUES ?',
      [ids.map(id => [companyId, roomId, id, joined])])
  }
  return { roomId, recipients: [...current, ...ids] }
}

async function changeMember(db, { companyId, userId }, room, { roomId, targetId, action }) {
  const target = room.members.find(m => m.id === targetId)
  check(target)
  if (action === 'leave') {
    check(targetId === userId && (!room.owner || room.members.length === 1), '먼저 방장을 위임해 주세요.')
  } else {
    check(room.kind && targetId !== userId && targetId !== room.ownerId)
    check(room.owner || (room.self.manager && !target.manager && action === 'remove'))
  }
  const keys = [companyId, roomId, targetId]
  if (action === 'leave' || action === 'remove') {
    await db.query(
      `UPDATE CHAT_MEMBERS SET OUT_TIME=GREATEST(NOW(),IN_TIME)
        WHERE COMPANY_ID=? AND ROOM_ID=? AND USER_ID=? AND OUT_TIME IS NULL`, keys)
    if (room.members.length === 1) {
      await db.query('UPDATE CHAT_ROOMS SET ROOM_DTIME=NOW() WHERE COMPANY_ID=? AND ROOM_ID=?', [companyId, roomId])
    }
  } else {
    check(['grant','revoke','transfer'].includes(action))
    if (action === 'transfer') {
      const name = room.name === room.self.name + '님의 단체방' ? target.name + '님의 단체방' : room.name
      await db.query('UPDATE CHAT_ROOMS SET ROOM_OWNER_ID=?, ROOM_NAME=? WHERE COMPANY_ID=? AND ROOM_ID=?',
        [targetId, name, companyId, roomId])
      // 새 방장에게 권한을 주고, 이전 방장은 일반 참여자가 된다.
      await setOnlyManager(db, companyId, roomId, targetId, [userId, targetId])
    } else {
      await db.query(
        `UPDATE CHAT_MEMBERS SET RM_PERMISSION=?
          WHERE COMPANY_ID=? AND ROOM_ID=? AND USER_ID=? AND OUT_TIME IS NULL`, [action === 'grant', ...keys])
    }
  }
  return { roomId, recipients: room.members.map(m => m.id) }
}

// 공지는 방에 있는 누구나 바꿀 수 있다. 참여 여부는 lockRoom에서 확인하고, 빈 내용은 공지를 내린다.
async function changeNotice(db, { companyId }, room, { roomId, text }) {
  check(room.kind || (room.members.length === 2 && room.members.every(m => m.approved)), '종료된 대화입니다.')
  check(typeof text === 'string' && text.trim().length <= 500, '공지는 500자까지 입력할 수 있습니다.')
  await db.query('UPDATE CHAT_ROOMS SET NOTICE=? WHERE COMPANY_ID=? AND ROOM_ID=?',
    [text.trim() || null, companyId, roomId])
  return { roomId, recipients: room.members.map(m => m.id) }
}

module.exports = { ChatError, check, validId, directory, listRooms, openDirect, lockRoom, invite, changeMember, changeNotice }
