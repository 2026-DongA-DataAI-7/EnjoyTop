import { localId } from '../data/localId'
const prepareAttachments = (files) => {
  const items = []
  const errors = []

  for (const file of files) {
    const dot = file.name.lastIndexOf('.')
    const ext = dot > 0 && dot < file.name.length - 1
      ? file.name.slice(dot + 1).toLowerCase()
      : null

    // ATTACHMENTS의 이름, 확장자, 바이트 수 범위
    if (!file.name || [...file.name].length > 255 || (ext && [...ext].length > 20)) {
      errors.push('파일 이름은 255자, 확장자는 20자까지 가능해요.')
    } else if (file.size > 4294967295) {
      errors.push('4GB 이상의 파일은 첨부할 수 없어요.')
    } else {
      items.push({ id: localId(), name: file.name, ext, size: file.size, file })
    }
  }

  return { items, error: [...new Set(errors)].join(' ') }
}

const isPhoto = item => item.file
  ? /^image\/(jpeg|png|webp|gif|avif|bmp)$/i.test(item.file.type)
  : /^(jpe?g|png|webp|gif|avif|bmp)$/i.test(item.ext ?? '')

const fileSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`
}

// 채팅방 목록의 마지막 메시지와 작성 중 표시에서 함께 사용해요.
const attachmentSummary = (items) => {
  if (!items?.length) return ''
  const label = items.every(isPhoto) ? '사진' : '파일'
  if (items.length === 1) return `${label} · ${items[0].name}`
  return `${label} ${items.length}개`
}

export { prepareAttachments, isPhoto, fileSize, attachmentSummary }
