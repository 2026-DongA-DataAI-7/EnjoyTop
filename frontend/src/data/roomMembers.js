// 채팅방 참여자 목록 가져오기
const getRoomMembers = (room, myId) => {
  if (room.type === 'group') {
    return room.members
  }

  return [
    { userId: myId, rmPermission: false },
    { userId: room.employee.id, rmPermission: false },
  ]
}

// 채팅방에서 사용자의 역할 확인
const getRoomRole = (room, userId) => {
  if (room?.type !== 'group') return null

  const member = room.members.find(
    (item) => item.userId === userId
  )

  if (!member) return null

  if (room.ownerId === userId) return 'owner'

  return member.rmPermission ? 'manager' : 'member'
}

// 상대방에게 사용할 수 있는 관리 기능 확인
const getMemberActions = (room, myId, targetId) => {
  const myRole = getRoomRole(room, myId)
  const targetRole = getRoomRole(room, targetId)

  const isOtherMember =
    myId !== targetId &&
    (targetRole === 'member' || targetRole === 'manager')

  const canManage = myRole === 'owner' && isOtherMember

  return {
    transfer: canManage,
    grant: canManage && targetRole === 'member',
    revoke: canManage && targetRole === 'manager',
    remove: canManage ||
      (myRole === 'manager' && targetRole === 'member'),
  }
}

// 관리 권한 변경 및 강제 퇴장 처리
const changeRoomMember = (room, myId, targetId, action) => {
  const allowed = getMemberActions(room, myId, targetId)

  if (allowed[action] !== true) return room
  // 방장 변경
  if (action === 'transfer') {
    return {
      ...room,
      ownerId: targetId,
      members: room.members.map((member) =>
        member.userId === myId || member.userId === targetId
          ? { ...member, rmPermission: false }
          : member
      ),
    }
  }

  // 강제 퇴장
  if (action === 'remove') {
    return {
      ...room,
      members: room.members.filter(
        (member) => member.userId !== targetId
      ),
    }
  }

  // 관리 권한 위임 및 회수
  return {
    ...room,
    members: room.members.map((member) =>
      member.userId === targetId
        ? { ...member, rmPermission: action === 'grant' }
        : member
    ),
  }
}

export { getRoomMembers, getRoomRole, getMemberActions, changeRoomMember }
export function canLeaveRoom(room, userId) {
  if (!room || userId == null) return false
  if (room.type !== 'group') return Boolean(room.employee)
  const role = getRoomRole(room, userId)
  return Boolean(role) && (role !== 'owner' || room.members.length === 1)
}

export function withoutRoom(values, id) {
  const next = { ...values }
  delete next[id]
  return next
}
