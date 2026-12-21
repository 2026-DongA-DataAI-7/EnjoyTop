const departments = [
    { id: 1, name: '기획1팀' },
    { id: 2, name: '개발팀' },
    { id: 3, name: '인사팀' }
]

const employees = [
  {
    id: 1,
    name: '김민수',
    loginId: 'kim',
    email: 'kim@example.com',
    positionId: 4,
    departmentId: 1,
  },
  {
    id: 2,
    name: '이서연',
    loginId: 'lee',
    email: 'lee@example.com',
    positionId: 2,
    departmentId: 2,
  },
]
const positions = [
  { id: 1, name: '사원' },
  { id: 2, name: '대리' },
  { id: 3, name: '과장' },
  { id: 4, name: '부장' }
]

export { departments, employees, positions }