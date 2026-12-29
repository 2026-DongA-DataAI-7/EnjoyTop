import { useEffect, useRef, useState } from 'react'
import { serverUrl } from '../api/server'
import { fileSize, isPhoto } from '../data/attachments'
import '../styles/ChatAttachments.css'

const AttachButton = ({ onPick }) => {
  const picker = useRef(null)

  return (
    <>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        aria-label="첨부 파일 선택"
        onChange={(event) => {
          const files = Array.from(event.target.files)
          event.target.value = ''
          if (files.length) onPick(files)
        }}
      />
      <button
        className="attach-button"
        type="button"
        aria-label="파일 및 이미지 첨부"
        title="파일 및 이미지 첨부"
        onClick={() => picker.current.click()}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path transform="rotate(35 12 12)" d="M18 10v6a6 6 0 0 1-12 0V6a4 4 0 0 1 8 0v10a2 2 0 0 1-4 0V7" />
        </svg>
      </button>
    </>
  )
}

const PhotoViewer = ({ url, name, onClose }) => {
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  return (
    <dialog className="attachment-viewer" ref={dialog} onClose={onClose} aria-label="이미지 크게 보기">
      <div>
        <strong>{name}</strong>
        <button type="button" onClick={() => dialog.current.close()}>닫기</button>
      </div>
      <img src={url} alt={name} />
    </dialog>
  )
}

const Attachment = ({ item, onRemove }) => {
  const imageRef = useRef(null)
  const linkRef = useRef(null)
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState('')
  const preview = isPhoto(item) && !failed
  const pending = Boolean(onRemove)
  const source = item.file ? undefined : serverUrl + '/chat/files/' + item.id

  // 파일을 문자열로 복사하지 않고 화면에서 사용할 때만 임시 주소를 만들어요.
  useEffect(() => {
    if (!item.file || (pending && !preview)) return
    const url = URL.createObjectURL(item.file)
    if (imageRef.current) imageRef.current.src = url
    if (linkRef.current) linkRef.current.href = url
    return () => URL.revokeObjectURL(url)
  }, [item.file, pending, preview])

  return (
    <li className="attachment-card" data-file-id={item.id}>
      {preview ? (
        <button
          type="button"
          className="attachment-photo"
          aria-label={`${item.name} 크게 보기`}
          onClick={() => setZoom(imageRef.current.src)}
        >
          <img ref={imageRef} src={source} alt={item.name} onError={() => setFailed(true)} />
        </button>
      ) : (
        <span className="attachment-type" aria-hidden="true">
          {item.ext?.slice(0, 4).toUpperCase() || '파일'}
        </span>
      )}
      <span className="attachment-info">
        <strong title={item.name}>{item.name}</strong>
        <small>{fileSize(item.size)}</small>
      </span>
      {pending ? (
        <button
          className="attachment-remove"
          type="button"
          aria-label={`${item.name} 첨부 취소`}
          onClick={() => onRemove(item.id)}
        >
          ×
        </button>
      ) : (
        <a ref={linkRef} href={source} download={item.name} aria-label={`${item.name} 다운로드`}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
          </svg>
        </a>
      )}
      {zoom && <PhotoViewer url={zoom} name={item.name} onClose={() => setZoom('')} />}
    </li>
  )
}

const ChatAttachments = ({ items, onRemove }) => {
  if (!items?.length) return null

  return (
    <ul
      className={onRemove ? 'chat-files pending-files' : 'chat-files sent-files'}
      aria-label={onRemove ? '전송할 첨부파일' : '첨부파일'}
    >
      {items.map((item) => <Attachment key={item.id} item={item} onRemove={onRemove} />)}
    </ul>
  )
}

export { AttachButton, ChatAttachments }
