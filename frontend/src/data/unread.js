// Messages are appended in display order. Edits keep the original id.
export function unreadCount(messages, lastReadId, userId) {
  let total = 0
  for (let i = messages.length - 1; i >= 0; i--) {
    const item = messages[i]
    if (lastReadId != null && item.id === lastReadId) break
    if (item.sender !== 'other' || Number(item.status) === 2 || item.deletedAt) continue
    if (userId != null && item.userId != null && String(item.userId) === String(userId)) continue
    total++
  }
  return total
}
