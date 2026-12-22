import { useState } from 'react'
import { departments, employees, positions } from '../data/organization'
import '../styles/Organization.css'


const tabs = ['팀원', '부서', '직책']

const EmployeeList = ({
    onGoHome,
    onSelectEmployee,
    selectedEmployee,
    rooms,
    draftsByRoom,
    recentEmployees,
}) => {
    const [tab, setTab] = useState('팀원')
    const [searchText, setSearchText] = useState('')
    const [openGroupId, setOpenGroupId] = useState(null)

    const keyword = searchText.trim().toLowerCase()

    const members = employees.map((employee) => ({
        ...employee,
        department: departments.find((item) => item.id === employee.departmentId)?.name ?? '부서 미지정',
        position: positions.find((item) => item.id === employee.positionId)?.name ?? '직급 미지정',
    }))

    const matches = members.filter((employee) =>
        [employee.name, employee.department, employee.position].some((value) =>
            value.toLowerCase().includes(keyword)
        )
    )

    const groupField = tab === '부서' ? 'departmentId' : 'positionId'
    const groups = tab === '부서' ? departments : positions

    const changeTab = (nextTab) => {
        setTab(nextTab)
        setOpenGroupId(null)
    }

    const renderEmployee = (employee) => {
        const room = rooms.find((item) => item.employee?.id === employee.id)
        const hasDraft = room && draftsByRoom[room.id]?.trim()
        
        return (
            <button
                key={employee.id}
                type="button"
                className="directory-row"
                aria-pressed={selectedEmployee?.id === employee.id}
                onClick={() => onSelectEmployee(employee)}
            >
                <span className="directory-avatar" aria-hidden="true">
                    {employee.name.slice(0, 1)}
                </span>

                <span className="directory-person">
                    <strong>{employee.name}</strong>
                    <small>
                        {employee.department} · {employee.position}
                        {hasDraft && ' · 작성 중'}
                    </small>
                </span>

            </button>
        )
    }

    return (
        <section className="org-panel directory" aria-label="임직원조회">
            <header className="directory-header">
                <h1>임직원조회</h1>
                <input
                    type="search"
                    aria-label="이름, 부서, 직급 검색"
                    placeholder="이름 · 부서 · 직급 검색"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                />
            </header>

            <div className="directory-tabs" role="group" aria-label="임직원조회 보기">
                {tabs.map((item) => (
                    <button
                        key={item}
                        type="button"
                        aria-pressed={tab === item}
                        onClick={() => changeTab(item)}
                    >
                        {item}
                    </button>
                ))}
            </div>

            <div className="directory-list">
                {tab === '팀원' && matches.map(renderEmployee)}

                {tab !== '팀원' && groups.map((group) => {
                    const groupMembers = matches.filter(
                        (employee) => employee[groupField] === group.id
                    )
                    if (keyword && groupMembers.length === 0) return null

                    const isOpen = Boolean(keyword) || openGroupId === group.id

                    return (
                        <div key={group.id}>
                            <button
                                type="button"
                                className="directory-group"
                                aria-expanded={isOpen}
                                disabled={Boolean(keyword)}
                                onClick={() => setOpenGroupId(isOpen ? null : group.id)}
                            >
                                {isOpen ? '▾' : '▸'} {group.name} · {groupMembers.length}명
                            </button>
                            {isOpen && groupMembers.map(renderEmployee)}
                            {isOpen && groupMembers.length === 0 && (
                                <p>등록된 직원이 없습니다.</p>
                            )}
                        </div>
                    )
                })}

                {keyword && matches.length === 0 && <p>검색 결과가 없습니다.</p>}
            </div>

            {recentEmployees.length > 0 && !keyword && (
                <details className="directory-recent">
                    <summary>최근 연락 {recentEmployees.length}명</summary>
                    {recentEmployees.map((employee) => (
                        <button
                            key={employee.id}
                            type="button"
                            onClick={() => onSelectEmployee(employee)}
                        >
                            {employee.name}
                        </button>
                    ))}
                </details>
            )}

            <button type="button" className="directory-home" onClick={onGoHome}>
                홈으로
            </button>
        </section>
    )
}

export default EmployeeList