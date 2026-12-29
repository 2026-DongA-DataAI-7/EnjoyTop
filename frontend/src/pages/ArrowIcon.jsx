// 글꼴에 따라 치우치지 않도록 화살표를 글자 대신 그림으로 그려요.
const ArrowIcon = ({ next = false }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={next ? 'M5.5 3l5 5-5 5' : 'M10.5 3l-5 5 5 5'} />
  </svg>
)

export default ArrowIcon
