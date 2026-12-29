// 로그인 / 회원가입 라우터 (MySQL 저장 방식)
const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/database');

const router = express.Router();

router.use((req, res, next) => {
  const values = [...Object.values(req.body || {}), ...Object.values(req.query)];
  if (values.some(value => value != null && !['string', 'number', 'boolean'].includes(typeof value))) {
    return res.status(400).json({ ok: false, message: '입력 형식을 확인해 주세요.' });
  }
  next();
});

// 회원가입
router.post('/join', async (req, res) => {
  try {
    const { password, departmentId, positionId } = req.body || {};
    // 앞뒤 빈칸은 지우고 확인·저장한다. 비밀번호는 입력한 그대로 쓴다.
    const [inviteCode, loginId, userName, email] = ['inviteCode', 'loginId', 'userName', 'email']
      .map(key => typeof req.body?.[key] === 'string' ? req.body[key].trim() : '');

    if (!inviteCode || !loginId || !userName || !email || typeof password !== 'string' || !password.trim()) {
      return res.status(400).json({ ok: false, message: '필수 정보를 모두 입력해 주세요.' });
    }

    // 초대코드로 회사 찾기
    const [companies] = await pool.query(
      'SELECT COMPANY_ID FROM COMPANIES WHERE COMPANY_CODE = ?',
      [inviteCode]
    );
    if (companies.length === 0) {
      return res.status(400).json({ ok: false, message: '회사 초대코드가 올바르지 않습니다.' });
    }
    const companyId = companies[0].COMPANY_ID;

    // 아이디/이메일 중복 확인. 대소문자를 구분하지 않는 DB 기준에 맞추려고 비교도 DB에서 한다.
    const [exists] = await pool.query(
      'SELECT LOGIN_ID = ? AS sameLoginId FROM USERS WHERE COMPANY_ID = ? AND (LOGIN_ID = ? OR EMAIL = ?)',
      [loginId, companyId, loginId, email]
    );
    if (exists.some((user) => user.sameLoginId)) {
      return res.status(409).json({ ok: false, message: '이미 사용 중인 아이디입니다.' });
    }
    if (exists.length > 0) {
      return res.status(409).json({ ok: false, message: '이미 가입된 이메일입니다.' });
    }

    // 프런트 부서/직급 id가 DB에 없으면 null로 저장해 가입이 막히지 않게 한다.
    let validDepartmentId = null;
    let validPositionId = null;
    if (departmentId) {
      const [rows] = await pool.query('SELECT DEPARTMENT_ID FROM DEPARTMENTS WHERE DEPARTMENT_ID = ? AND COMPANY_ID = ?', [departmentId, companyId]);
      if (rows.length > 0) validDepartmentId = Number(departmentId);
    }
    if (positionId) {
      const [rows] = await pool.query('SELECT POSITION_ID FROM POSITIONS WHERE POSITION_ID = ? AND COMPANY_ID = ? AND DEPARTMENT_ID = ?', [positionId, companyId, validDepartmentId]);
      if (rows.length > 0) validPositionId = Number(positionId);
    }

    if (!validDepartmentId) {
      const [rows] = await pool.query('SELECT DEPARTMENT_ID FROM DEPARTMENTS WHERE COMPANY_ID = ? ORDER BY DEPARTMENT_ID LIMIT 1', [companyId]);
      if (rows.length > 0) validDepartmentId = rows[0].DEPARTMENT_ID;
    }
    if (!validPositionId && validDepartmentId) {
      const [rows] = await pool.query('SELECT POSITION_ID FROM POSITIONS WHERE COMPANY_ID = ? AND DEPARTMENT_ID = ? ORDER BY POSITION_LEVEL LIMIT 1', [companyId, validDepartmentId]);
      if (rows.length > 0) validPositionId = rows[0].POSITION_ID;
    }
    if (!validDepartmentId || !validPositionId) {
      return res.status(400).json({ ok: false, message: '부서와 직급 데이터가 없습니다.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const [result] = await pool.query(
      `INSERT INTO USERS
       (COMPANY_ID, DEPARTMENT_ID, LOGIN_ID, NAME, EMAIL, POSITION_ID, PASSWORD_HASH, IS_AGREE, IS_APPROVED, IS_ADMIN, SIGNUP_AT)
       SELECT COMPANY_ID, ?, ?, ?, ?, ?, ?, 1, AUTO_APPROVE, 0, NOW() FROM COMPANIES
       WHERE COMPANY_ID=? AND COMPANY_CODE=?`,
      [
        validDepartmentId,
        loginId,
        userName,
        email,
        validPositionId,
        passwordHash,
        companyId, inviteCode,
      ]
    );
    if (!result.affectedRows) return res.status(400).json({ ok: false, message: '회사 코드를 확인해 주세요.' });
    const [[joined]] = await pool.query('SELECT IS_APPROVED FROM USERS WHERE COMPANY_ID=? AND USER_ID=?', [companyId, result.insertId]);
    req.app.locals.signupChanged(companyId, Boolean(joined.IS_APPROVED));

    return res.status(201).json({
      ok: true,
      message: joined.IS_APPROVED ? '가입이 완료되었습니다. 로그인해 주세요.' : '회원가입 신청 완료. 관리자 승인 후 로그인할 수 있습니다.',
      user: { userId: result.insertId, loginId, userName },
    });
  } catch (err) {
    // 위의 중복 확인을 동시에 통과한 가입은 DB의 중복 방지에서 걸린다.
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ ok: false, message: '이미 사용 중인 아이디 또는 이메일입니다.' });
    }
    console.error(err);
    return res.status(500).json({ ok: false, message: '서버 오류가 발생했습니다.' });
  }
});

// 로그인
router.post('/login', async (req, res) => {
  try {
    const { inviteCode, organizationCode, loginId, password } = req.body || {};
    if (typeof loginId !== 'string' || !loginId || typeof password !== 'string' || !password) {
      return res.status(400).json({ ok: false, message: '아이디와 비밀번호를 입력해 주세요.' });
    }
    const companyCode = inviteCode || organizationCode;
    if ((companyCode && typeof companyCode !== 'string') || (process.env.WORKFIT_SHARE === '1' && !companyCode)) {
      return res.status(400).json({ ok: false, message: '회사 코드를 입력해 주세요.' });
    }
    let users;
    if (companyCode) {
      const [companies] = await pool.query('SELECT COMPANY_ID FROM COMPANIES WHERE COMPANY_CODE = ?', [companyCode]);
      if (companies.length === 0) return res.status(400).json({ ok: false, message: '회사 코드가 올바르지 않습니다.' });
      [users] = await pool.query('SELECT * FROM USERS WHERE COMPANY_ID = ? AND LOGIN_ID = ?', [companies[0].COMPANY_ID, loginId]);
    } else {
      [users] = await pool.query('SELECT * FROM USERS WHERE LOGIN_ID = ?', [loginId]);
      if (users.length > 1) return res.status(400).json({ ok: false, message: '회사 코드를 입력해 주세요.' });
    }
    const user = users[0];

    if (!user || !(await bcrypt.compare(String(password), user.PASSWORD_HASH))) {
      return res.status(401).json({ ok: false, message: '아이디 또는 비밀번호가 올바르지 않습니다.' });
    }
    if (!user.IS_APPROVED) {
      if (user.REVIEWED_AT) return res.status(403).json({ ok: false, message: '가입 신청이 거절되었습니다. 회사 관리자에게 문의해 주세요.' });
      return res.status(403).json({ ok: false, message: '관리자 승인 후 로그인할 수 있습니다.' });
    }

    const previousId = req.sessionID;
    await new Promise((resolve, reject) => req.session.regenerate(err => err ? reject(err) : resolve()));
    req.app.locals.disconnectSession(previousId);
    req.session.user = {
      userId: user.USER_ID,
      companyId: user.COMPANY_ID,
      organizationCode: companyCode || '',
      loginId: user.LOGIN_ID,
      userName: user.NAME,
      email: user.EMAIL,
      departmentId: user.DEPARTMENT_ID,
      positionId: user.POSITION_ID,
      isAdmin: Boolean(user.IS_ADMIN),
    };
    return res.json({ ok: true, message: '로그인 성공', user: req.session.user });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: '서버 오류가 발생했습니다.' });
  }
});

// 내 정보
router.get('/me', (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ ok: false, message: '로그인이 필요합니다.' });
  }
  return res.json({ ok: true, user: req.session.user });
});

// 로그아웃
router.post('/logout', (req, res) => {
  const sessionId = req.sessionID;
  req.session.destroy(err => {
    if (err) return res.status(500).json({ ok: false, message: '로그아웃에 실패했습니다.' });
    req.app.locals.disconnectSession(sessionId);
    res.clearCookie('connect.sid');
    res.json({ ok: true, message: '로그아웃 완료' });
  });
});

// 회사 코드로 부서·직급 조회 (회원가입 선택용)
router.get('/organization', async (req, res) => {
  try {
    const code = req.query.code;
    if (typeof code !== 'string' || !code) return res.status(400).json({ ok: false, message: '회사 코드를 입력해 주세요.' });
    const [companies] = await pool.query('SELECT COMPANY_ID, COMPANY_NAME FROM COMPANIES WHERE COMPANY_CODE = ?', [code]);
    if (companies.length === 0) return res.status(404).json({ ok: false, message: '회사 코드가 올바르지 않습니다.' });
    const companyId = companies[0].COMPANY_ID;
    const [departments] = await pool.query('SELECT DEPARTMENT_ID, DEPARTMENT_NAME, UPPER_DEPARTMENT_ID FROM DEPARTMENTS WHERE COMPANY_ID = ? ORDER BY DEPARTMENT_ID', [companyId]);
    const [positions] = await pool.query('SELECT POSITION_ID, DEPARTMENT_ID, POSITION_NAME, POSITION_LEVEL FROM POSITIONS WHERE COMPANY_ID = ? ORDER BY DEPARTMENT_ID, POSITION_LEVEL', [companyId]);
    return res.json({ ok: true, company: companies[0], departments, positions });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: '서버 오류가 발생했습니다.' });
  }
});

module.exports = router;
