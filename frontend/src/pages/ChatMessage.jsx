import { useEffect, useId, useRef, useState } from 'react'
import { MESSAGE_LIMIT, canEditText, canChangeMessage, messageText } from '../data/messages'
import { ChatAttachments } from './ChatAttachments'
import '../styles/ChatMessage.css'

// 입력 중이던 새 메시지와 수정할 메시지를 각각 관리해요.
const MessageDialog = ({ item, action, onChange, onClose }) => {
  const dialogRef = useRef(null)
  const titleId = useId()
  const editing = action === 'edit'
  const [value, setValue] = useState(editing ? item.text ?? '' : '')
  const canSubmit = !editing || canEditText(item, value)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  const submit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return
    if (await onChange(item.id, action, value)) dialogRef.current?.close()
  }

  const handleKeyDown = (event) => {
    if (event.key !== 'Enter' || event.shiftKey) return
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
    event.preventDefault()
    if (canSubmit) event.currentTarget.form.requestSubmit()
  }

  return (
    <dialog className="message-dialog" ref={dialogRef} aria-labelledby={titleId} onClose={onClose}>
      <form onSubmit={submit}>
        <h2 id={titleId}>{editing ? '메시지 수정' : '메시지를 삭제할까요?'}</h2>
        {editing ? (
          <>
            <textarea
              aria-label="수정할 메시지"
              placeholder={item.attachments?.length ? '첨부파일 설명을 입력하세요' : '메시지를 입력하세요'}
              value={value}
              maxLength={MESSAGE_LIMIT}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={4}
            />
            <small>Enter로 저장 · Shift + Enter로 줄바꿈</small>
          </>
        ) : (
          <p>{item.attachments?.length
            ? '첨부파일도 함께 삭제돼요. 채팅방에서는 다시 열 수 없어요.'
            : '채팅방과 대화 목록에 ‘삭제된 메시지입니다.’로 표시돼요.'}</p>
        )}
        <div className="message-buttons">
          <button type="button" onClick={() => dialogRef.current.close()}>취소</button>
          <button type="submit" disabled={!canSubmit} className={editing ? 'save' : 'remove'}>
            {editing ? '저장' : '삭제'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

const MessageActions = ({ item, canChange, onChange, onAddMeeting }) => {
  const [mode, setMode] = useState('')
  const toolsRef = useRef(null)
  const triggerRef = useRef(null)

  // 메뉴를 연 동안만 바깥 클릭과 키보드 포커스 이동을 확인해요.
  useEffect(() => {
    if (mode !== 'menu') return
    const closeOutside = (event) => {
      if (!toolsRef.current?.contains(event.target)) setMode('')
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [mode])

  const close = () => {
    setMode('')
    triggerRef.current?.focus({ preventScroll: true })
  }

  return (
    <div className="message-tools" ref={toolsRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && mode === 'menu') close()
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="message-more"
        aria-label="메시지 더보기"
        aria-expanded={mode === 'menu'}
        onClick={() => setMode(mode === 'menu' ? '' : 'menu')}
      >
        ⋮
      </button>
      {mode === 'menu' && (
        <div className="message-menu" role="group" aria-label="메시지 관리">
          {!item.meeting?.saved && (
            <button type="button" onClick={() => { close(); onAddMeeting() }}>일정 추가</button>
          )}
          {canChange && (
            <>
              <button type="button" onClick={() => setMode('edit')}>수정</button>
              <button type="button" className="remove" onClick={() => setMode('delete')}>삭제</button>
            </>
          )}
        </div>
      )}
      {(mode === 'edit' || mode === 'delete') && (
        <MessageDialog item={item} action={mode} onChange={onChange} onClose={close} />
      )}
    </div>
  )
}

const ChatMessage = ({ item, isGroup, myId, onChange, onOpenSchedule, onAddMeeting, meetingHidden, onSkipMeeting, timeHidden }) => {
  const text = messageText(item)
  const canChange = canChangeMessage(item, myId)
  const showActions = item.status !== 2 && (canChange || !item.meeting?.saved)
  const actions = showActions && (
    <MessageActions item={item} canChange={canChange} onChange={onChange} onAddMeeting={onAddMeeting} />
  )
  return (
    <li data-message-id={item.id} className={`chat-message ${item.sender}`}>
      {isGroup && item.sender === 'other' && <strong className="chat-sender">{item.senderName}</strong>}
      <div className="message-line">
        {item.sender === 'me' && actions}
        <div className={`chat-bubble ${item.sender}`} data-deleted={item.status === 2}>
          {text && <span>{text}</span>}
          {item.status !== 2 && <ChatAttachments items={item.attachments} />}
        </div>
        {item.sender !== 'me' && actions}
      </div>
      {item.status !== 2 && item.meeting && (
        !item.meeting.saved ? !meetingHidden && (
          <div className="chat-calendar-ask">
            <span>일정에 추가할까요? <b>{item.meeting.date} {item.meeting.time}</b></span>
            <button type="button" aria-label={item.meeting.title + ' 일정에 추가'}
              onClick={onAddMeeting}>추가</button>
            <button type="button" className="chat-calendar-skip" title="닫기"
              aria-label={item.meeting.title + ' 일정 제안 닫기'} onClick={onSkipMeeting}>×</button>
          </div>
        ) : (
          <button type="button" className="chat-calendar-link"
            onClick={() => onOpenSchedule(item.meeting.saved.date)}>
            내 일정에 등록됨{' · '}{item.meeting.saved.date} {item.meeting.saved.time} ›
          </button>
        )
      )}
      {(!timeHidden || item.status === 1) && (
        <span className="chat-time">
          {[item.status === 1 && '수정됨', !timeHidden && item.time].filter(Boolean).join(' · ')}
        </span>
      )}
    </li>
  )
}

export default ChatMessage
