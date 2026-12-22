import { useRef } from 'react'
import { employees } from '../data/organization'
import { getMemberActions, getRoomRole } from '../data/roomMembers'
import '../styles/RoomMembers.css'

// 채팅방 역할 이름
const roleNames = {
  owner: '방장',
  manager: '방 관리자',
  member: '참여자',
}

const RoomMembers = ({
  room,
  currentUser,
  onOpen,
  onMemberAction
}) => {

  const dialogRef = useRef(null)

  // 참여자 목록 열기
  const openMembers = () => {
    onOpen()
    dialogRef.current.showModal()
  }

  // 참여자 강제 퇴장
  const removeMember = (userId, name) => {
    if (window.confirm(`${name}님을 이 단체방에서 내보낼까요?`)) {
      onMemberAction(userId, 'remove')
    }
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={openMembers}
      >
        참여자
      </button>

      <dialog
        className="room-members"
        ref={dialogRef}
        aria-labelledby="membersTitle"
      >

        <div className="members-heading">
          <h2 id="membersTitle">
            참여자
            <span aria-live="polite">
              {room.members.length} / {room.maxMembers}명
            </span>
          </h2>

          <button
            type="button"
            onClick={() => dialogRef.current.close()}
          >
            닫기
          </button>
        </div>

        <p>
          방 관리자는 직원을 초대하거나 일반 참여자를 내보낼 수 있어요.
        </p>

        <ul>
          {room.members.map(({ userId }) => {

            const isMe = currentUser.id === userId

            const person = isMe
              ? currentUser
              : employees.find((item) => item.id === userId)

            const name = person?.name ?? `사용자 ${userId}`

            const role = getRoomRole(room, userId)

            const actions = getMemberActions(
              room,
              currentUser.id,
              userId
            )

            return (
              <li key={userId}>

                <span
                  className="members-avatar"
                  aria-hidden="true"
                >
                  {name.slice(0, 1)}
                </span>

                <div className="members-person">
                  <strong>
                    {name}{isMe && ' (나)'}
                  </strong>

                  <span data-role={role}>
                    {roleNames[role]}
                  </span>
                </div>

                {/* 관리 권한 위임 및 회수 */}
                {(actions.grant || actions.revoke) && (
                  <button
                    type="button"
                    className="members-permission"
                    aria-label={`${name} 관리 권한 ${actions.grant ? '위임' : '회수'}`}
                    onClick={() =>
                      onMemberAction(
                        userId,
                        actions.grant ? 'grant' : 'revoke'
                      )
                    }
                  >
                    {actions.grant ? '권한 위임' : '권한 회수'}
                  </button>
                )}

                {/* 방장 넘기기 */}
                {actions.transfer && (
                  <button
                    type="button"
                    className="members-permission"
                    aria-label={`${name}님에게 방장 넘기기`}
                    onClick={() => {
                      if (window.confirm(
                        `${name}님에게 방장을 넘기면 나는 일반 참여자가 돼요. 계속할까요?`
                      )) {
                        onMemberAction(userId, 'transfer')
                      }
                    }}
                  >
                    방장 넘기기
                  </button>
                )}
                {/* 강제 퇴장 */}
                {actions.remove && (
                  <button
                    type="button"
                    className="members-remove"
                    aria-label={`${name} 내보내기`}
                    onClick={() => removeMember(userId, name)}
                  >
                    내보내기
                  </button>
                )}

              </li>
            )
          })}
        </ul>
        {/* 채팅방 나가기 */}
        {room.ownerId === currentUser.id && room.members.length > 1 ? (
          <p>나가려면 먼저 다른 참여자에게 방장을 넘겨주세요.</p>
        ) : (
          <button
            type="button"
            className="members-remove"
            onClick={() => {
              if (window.confirm('이 단체방에서 나갈까요?')) {
                onMemberAction(currentUser.id, 'leave')
              }
            }}
          >
            채팅방 나가기
          </button>
        )}
      </dialog>
    </>
  )
}

export default RoomMembers