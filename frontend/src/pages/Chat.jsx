import React from 'react'
import { useEffect, useRef, useContext, useState } from 'react'
import { RelationContext } from '../context/RelationContext'
import '../styles/Chat.css'
import chatBgUrban from '../assets/chat-bg-urban.jpg'
import RoomInvite from './RoomInvite'
import RoomMembers from './RoomMember'


const Chat = ({
    employee,
    room,
    currentUser,
    onMemberAction,
    canInvite,
    canSetLimit,
    onApplyInvite,
    messages,
    onSendMessage,
    notice,
    canManageNotice,
    onSaveNotice,
    onRemoveNotice,
    toneLevel,
    inputText,
    toneEnabled,
    onToggleTone,
    onDraftChange: setInputText
}) => {
    const [editingNotice, setEditingNotice] = useState(false)
    const [noticeDraft, setNoticeDraft] = useState('')
    const [inviteOpen, setInviteOpen] = useState(false)
    const isGroup = room.type === 'group'
    const { relationsByEmployee } = useContext(RelationContext)
    const relation = employee ? relationsByEmployee[employee.id] : null


    const previewByRelation = {
        '직속 상사': '네, 오늘 오후 4시까지 자료를 공유드리겠습니다.',
        '거래처': '요청하신 자료를 오늘 오후 4시까지 전달드리겠습니다.',
        '동료': '네, 오늘 오후 4시까지 자료 공유할게요.',
        '후배': '오늘 오후 4시까지 자료 보내드릴게요.'
    }
    const previewByLevel = {
        '격식 강조': '요청하신 자료를 오늘 오후 4시까지 공유드리겠습니다.',
        '균형': previewByRelation[relation],
        '부드럽게': '네, 오늘 오후 4시까지 자료 보내드릴게요.'
    }

    const previewText = previewByLevel[toneLevel]
    const lastMessage = messages[messages.length - 1]
    let suggestedReply = ''

    if (lastMessage?.sender === 'other') {
        const text = lastMessage.text
        const formal = toneEnabled && (
            toneLevel === '격식 강조' ||
            (toneLevel === '균형' && ['직속 상사', '거래처'].includes(relation))
        )

        if (text.includes('회의') && (text.includes('몇 시') || text.includes('시간'))) {
            suggestedReply = formal
                ? '회의 시작 시간을 확인한 뒤 알려드리겠습니다.'
                : '회의 시작 시간을 확인해서 알려드릴게요.'
        } else if (text.includes('자료')) {
            suggestedReply = formal
                ? '말씀하신 자료를 확인한 뒤 회신드리겠습니다.'
                : '말씀하신 자료를 확인하고 답드릴게요.'
        }
    }

    const chatListRef = useRef(null)
    const inputRef = useRef(null)
    const followLatestRef = useRef(true)

    const handleChatScroll = (e) => {
        const list = e.currentTarget
        const distanceFromBottom =
            list.scrollHeight - list.scrollTop - list.clientHeight

        followLatestRef.current = distanceFromBottom <= 24
    }

    useEffect(() => {
        const list = chatListRef.current

        if (list && followLatestRef.current) {
            list.scrollTop = list.scrollHeight
        }
    }, [messages])
    const handleSend = (e) => {
        e.preventDefault()
        const text = inputText.trim()
        if (text === '') return

        const newMessage = {
            id: crypto.randomUUID(), sender: 'me', text,
            time: new Date().toLocaleTimeString('ko-KR', {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true
            })
        }
        followLatestRef.current = true
        onSendMessage(newMessage)
        setInputText('')
        inputRef.current?.focus()
    }
    const today = new Date().toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    })
    return (
        <div className="chat-window">
            <header className="chat-header">
                <h1>
                    {isGroup ? room.name : `${employee.name} ${employee.position}님`}
                    <span>
                        {isGroup
                            ? ` · ${room.members.length}/${room.maxMembers}명`
                            : ` · ${employee.department}`}
                    </span>
                </h1>
                <button
                    type="button"
                    aria-label="관계 말투"
                    aria-pressed={toneEnabled}
                    onClick={onToggleTone}
                >
                    관계 말투 {toneEnabled ? 'ON' : 'OFF'}
                </button>
                {isGroup && (
                    <RoomMembers
                        room={room}
                        currentUser={currentUser}
                        onOpen={() => setInviteOpen(false)}
                        onMemberAction={onMemberAction}
                    />
                )}
                {canInvite && (
                    <button
                        type="button"
                        aria-expanded={inviteOpen}
                        onClick={() => setInviteOpen((prev) => !prev)}
                    >
                        {canSetLimit ? '초대 · 인원 설정' : '초대'}
                    </button>
                )}
            </header>
            {canInvite && inviteOpen && (
                <RoomInvite
                    room={room}
                    canSetLimit={canSetLimit}
                    onClose={() => setInviteOpen(false)}
                    onApply={(ids, max) => {
                        onApplyInvite(ids, max)
                        setInviteOpen(false)
                    }}
                />
            )}

            {(notice || canManageNotice) && (
                <section className="room-notice" aria-label="채팅방 공지">
                    {canManageNotice && editingNotice ? (
                        <form
                            onSubmit={(e) => {
                                e.preventDefault()
                                if (!noticeDraft.trim()) return
                                onSaveNotice(noticeDraft)
                                setEditingNotice(false)
                            }}
                        >
                            <label htmlFor="roomNotice">공지사항</label>
                            <input
                                id="roomNotice"
                                autoFocus
                                value={noticeDraft}
                                placeholder="채팅방에 알릴 내용을 입력하세요"
                                onChange={(e) => setNoticeDraft(e.target.value)}
                            />
                            <button type="submit" disabled={!noticeDraft.trim()}>저장</button>
                            <button type="button" onClick={() => setEditingNotice(false)}>취소</button>
                            {notice && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (!window.confirm('이 채팅방의 공지를 내릴까요?')) return
                                        onRemoveNotice()
                                        setNoticeDraft('')
                                        setEditingNotice(false)
                                    }}
                                >
                                    공지 내리기
                                </button>
                            )}
                        </form>
                    ) : (
                        <div className="room-notice-bar">
                            <strong>공지</strong>
                            <span>{notice || '등록된 공지가 없어요.'}</span>

                            {canManageNotice && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setNoticeDraft(notice)
                                        setEditingNotice(true)
                                    }}
                                >
                                    {notice ? '수정' : '등록'}
                                </button>
                            )}
                        </div>
                    )}
                </section>
            )}

            <ul
                className="chat-list"
                style={{ backgroundImage: `url("${chatBgUrban}")` }}
                aria-label="대화 목록"
                ref={chatListRef}
                onScroll={handleChatScroll}
            >

                {messages.length === 0 ? (
                    <li className="chat-empty">
                        {employee ? `${employee.name} ${employee.position}님에게` : '상대에게'} 첫 메시지를 보내보세요.
                    </li>
                ) : (
                    <li className="chat-date">{today}</li>
                )}
                {messages.map((item) => (
                    <li key={item.id} className={`chat-message ${item.sender}`}>
                        <div className={`chat-bubble ${item.sender}`}>{item.text}</div>
                        <span className="chat-time">{item.time}</span>
                    </li>
                ))}
            </ul>
            {toneEnabled && relation != null && (
                <section className="tone-preview" aria-label="말투 미리보기">
                    <strong>{relation} · {toneLevel} · 말투 예시</strong>
                    <p>{previewText}</p>

                    <button
                        type="button"
                        onClick={() => {
                            setInputText(previewText)
                            inputRef.current?.focus()
                        }}
                    >
                        적용
                    </button>
                </section>
            )}
            {suggestedReply && (
                <section className="tone-preview" aria-label="추천 답장">
                    <strong>추천 답장 · 테스트</strong>
                    <p>{suggestedReply}</p>

                    <button
                        type="button"
                        onClick={() => {
                            setInputText(suggestedReply)
                            inputRef.current?.focus()
                        }}
                    >
                        입력창에 넣기
                    </button>
                </section>
            )}
            <form className="chat-compose" onSubmit={handleSend}>
                <label htmlFor="chatInput">메시지</label>
                {inputText.trim() !== '' && <small className="draft-status">작성 중</small>}
                <input
                    id="chatInput"
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.nativeEvent.isComposing) {
                            e.preventDefault()
                        }
                    }}
                    placeholder="메시지를 입력하세요"
                    ref={inputRef}
                />
                <button type="submit" disabled={inputText.trim() === ''}>
                    전송
                </button>
            </form>

        </div >
    )

}
export default Chat