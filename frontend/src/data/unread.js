// 기존 브라우저의 마지막 읽음 위치는 서버에서 접근을 검증한 뒤에만 반영한다.
export async function importReadMarkers(socket, rooms, companyId, userId) {
  const key = 'workfit.read.v1.' + companyId + '.' + userId
  try {
    const markers = JSON.parse(localStorage.getItem(key))
    if (!markers) return
    for (const room of rooms) {
      const messageId = markers[room.id]
      const self = room.members.find(m => m.userId === userId)
      if (!Number.isSafeInteger(messageId) || !self || messageId <= (self.readId ?? 0)) continue
      if (!socket.connected) return
      const result = await socket.timeout(12000).emitWithAck('chat:read', {
        roomId: room.id, membershipId: room.membershipId, messageId,
      })
      if (!result.ok) return
    }
    localStorage.removeItem(key)
  } catch { /* 저장소 접근 실패나 연결 끊김은 다음 접속에서 다시 시도한다. */ }
}

export function unreadPeople(item, members) {
  if (item.status === 2 || item.deletedAt) return 0
  const sent = Date.parse(item.sentAt)
  return members.filter(member => member.approved && member.userId !== item.userId &&
    Date.parse(member.joinedAt) <= sent && (member.readId ?? 0) < item.id).length
}
