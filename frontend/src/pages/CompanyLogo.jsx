import '../styles/CompanyLogo.css'

// 관리자가 올린 로고는 한 장으로, 기본 로고는 아이콘과 글자를 나란히 보여줘요.
const CompanyLogo = ({ logo }) => (
  <span className="company-logo">
    {logo.image ? <img className="company-logo-image" src={logo.image} alt={logo.name} /> : <>
      <img className="company-logo-icon" src={logo.icon} alt="" />
      <img className="company-logo-wordmark" src={logo.wordmark} height={logo.height} alt={logo.name} />
    </>}
  </span>
)

export default CompanyLogo
