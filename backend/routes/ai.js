const { createHash } = require('node:crypto')

// Read-only. The browser supplies the draft, never the history or speaker identities.
const historySql = `
 SELECT m.USER_ID AS author, m.CONTENT AS body
 FROM CHAT_MEMBERS c
 JOIN CHAT_ROOMS r ON r.COMPANY_ID=c.COMPANY_ID AND r.ROOM_ID=c.ROOM_ID
 JOIN USERS u ON u.COMPANY_ID=c.COMPANY_ID AND u.USER_ID=c.USER_ID
 LEFT JOIN MESSAGES m ON m.COMPANY_ID=c.COMPANY_ID AND m.ROOM_ID=c.ROOM_ID
   AND m.SENT_AT>=c.IN_TIME AND m.STATUS IN (0,1) AND TRIM(m.CONTENT)<>''
 WHERE c.COMPANY_ID=? AND c.USER_ID=? AND c.ROOM_ID=? AND c.CHAT_MEMBER_ID=?
   AND c.OUT_TIME IS NULL AND r.ROOM_DTIME IS NULL AND u.IS_APPROVED=1
 ORDER BY m.MESSAGE_ID DESC LIMIT 5`

module.exports = function registerAI(app, pool, origin) {
  const url = (process.env.AI_SERVER_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '') + '/recommend'
  const headers = { 'Content-Type': 'application/json' }
  app.post('/api/ai/recommend', async (req, res) => {
    res.set('Cache-Control', 'no-store')
    const fail = (status, message) => res.status(status).json({ message })
    if (!req.session?.user) return fail(401, '다시 로그인해 주세요.')
    if (req.headers.origin && req.headers.origin !== origin) return fail(403, '접속 주소를 확인해 주세요.')
    if (!req.is('application/json')) return fail(415, 'JSON 요청이 필요해요.')
    const { companyId, userId } = req.session.user
    const { roomId, membershipId, text, relation, level, draft, revision } = req.body || {}
    if (![roomId, membershipId, revision].every(x => Number.isSafeInteger(x) && x > 0) ||
        revision >= Number.MAX_SAFE_INTEGER || revision % 2 ||
        typeof draft !== 'string' || !/^[a-f0-9]{32}$/.test(draft) ||
        !['상사','후배','동료','거래처'].includes(relation) ||
        !['균형','부드럽게','격식 강조'].includes(level) ||
        typeof text !== 'string' || !text.trim() || [...text].length > 700)
      return fail(422, '추천할 문장이나 설정을 확인해 주세요.')
    const draft_id = createHash('sha256').update(JSON.stringify([req.sessionID,companyId,userId,roomId,membershipId,draft])).digest('hex')
    const formal = level === '격식 강조' || (level === '균형' && ['상사','거래처'].includes(relation))
    const controller = new AbortController()
    let pending = false
    // Reserve the next odd revision to invalidate this exact draft on disconnect.
    const cancel = () => {
      if (!pending) return
      pending = false
      controller.abort()
      fetch(url, { method:'POST', headers, redirect:'error', signal:AbortSignal.timeout(2500),
        body:JSON.stringify({draft_id, revision:revision+1, cancel:true}) })
        .then(r => r.body?.cancel()).catch(() => {})
    }
    res.once('close', cancel)
    let timer
    try {
      const [rows] = await pool.query(historySql, [companyId,userId,roomId,membershipId])
      if (res.destroyed) return
      if (!rows.length) return fail(403, '현재 참여 중인 대화방을 확인해 주세요.')
      const history = rows.filter(x => x.body?.trim()).reverse().map(x => ({
        speaker: x.author === userId ? 'self' : 'other', text: [...x.body].slice(-240).join('')
      }))
      pending = true
      timer = setTimeout(cancel, 60000)
      const result = await fetch(url, {method:'POST', headers, redirect:'error', signal:controller.signal,
        body:JSON.stringify({draft_id, revision, text, history, limit:5, relation, tone:formal?'합니다체':'해요체'})})
      const data = await result.json()
      pending = false
      if (res.destroyed) return
      if (result.status === 409) return fail(409, '입력이 변경됐어요.')
      if (result.status === 422) return fail(422, '문장을 조금 짧게 나눠 주세요.')
      if (!result.ok || data.draft_id !== draft_id || data.revision !== revision || !Array.isArray(data.suggestions))
        return fail(503, 'AI 추천을 사용할 수 없어요. 직접 전송할 수 있어요.')
      const suggestions = [...new Set(data.suggestions.map(x => x?.text?.trim()).filter(t => t && t.length <= 3000 && !/[\r\n]/.test(t)))].slice(0,3)
      return res.json({revision, suggestions})
    } catch (error) {
      if (!res.destroyed) {
        console.warn('WORKFIT AI', error.cause?.code || error.code || error.name)
        return fail(503, 'AI 연결을 확인해 주세요. 직접 전송할 수 있어요.')
      }
    } finally {
      clearTimeout(timer)
      res.off('close', cancel)
    }
  })
}
