import '../styles/CompanyLogo.css'

// 회사 아이콘과 글자 로고를 나란히 보여줘요.
const CompanyLogo = ({ logo }) => (
  <span className="company-logo">
    <img className="company-logo-icon" src={logo.icon} alt="" />
    <img className="company-logo-wordmark" src={logo.wordmark} height={logo.height} alt={logo.name} />
  </span>
)

export default CompanyLogo
