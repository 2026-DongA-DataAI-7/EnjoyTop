import { attachmentSummary } from './attachments'

const MESSAGE_LIMIT = 3000

// MESSAGES.STATUS 값은 전송 0, 수정 1, 삭제 2로 구분해요.
const messageText = (message) => {
  if (message?.status === 2) return '삭제된 메시지입니다.'
  return message?.text ?? ''
}

// 파일 이름은 목록에만 표시하고 자동 답장에는 사용하지 않아요.
const messagePreview = (message) =>
  messageText(message) || attachmentSummary(message?.attachments)

const canEditText = (message, value) => {
  if (typeof value !== 'string') return false
  const text = value.trim()
  const hasContent = text !== '' || (message.attachments?.length ?? 0) > 0
  return hasContent && text.length <= MESSAGE_LIMIT && text !== (message.text ?? '')
}

const canChangeMessage = (message, myId) =>
  message.sender === 'me' &&
  (message.userId == null || message.userId === myId) &&
  message.status !== 2

// 삭제해도 원래 text는 유지해요. 화면에는 messageText()로만 표시해요.
const changeMessage = (message, myId, action, value, now) => {
  if (!canChangeMessage(message, myId)) return message

  if (action === 'delete') {
    return { ...message, status: 2, deletedAt: now, attachments: [] }
  }

  if (action !== 'edit' || !canEditText(message, value)) return message
  return { ...message, text: value.trim() || null, status: 1, editedAt: now }
}

export { MESSAGE_LIMIT, messageText, messagePreview, canEditText, canChangeMessage, changeMessage }
