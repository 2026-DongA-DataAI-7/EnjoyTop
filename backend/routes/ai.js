const { createHash, randomUUID } = require('node:crypto')

// Read-only. The browser supplies the draft, never the history or speaker identities.
const { encode, decode, tones, schemaReady } = require('../relationCodec')
const historySql = `
 SELECT m.USER_ID AS author, m.CONTENT AS body, rel.RELATION_TYPE AS relationType
 FROM CHAT_MEMBERS c
 JOIN CHAT_ROOMS r ON r.COMPANY_ID=c.COMPANY_ID AND r.ROOM_ID=c.ROOM_ID
 JOIN USERS u ON u.COMPANY_ID=c.COMPANY_ID AND u.USER_ID=c.USER_ID
 LEFT JOIN CHAT_MEMBERS peer ON r.ROOM_TYPE=0 AND peer.COMPANY_ID=c.COMPANY_ID
   AND peer.ROOM_ID=c.ROOM_ID AND peer.USER_ID<>c.USER_ID AND peer.OUT_TIME IS NULL
 LEFT JOIN RELATIONS rel ON rel.COMPANY_ID=c.COMPANY_ID AND rel.USER_ID=c.USER_ID AND rel.TARGET_ID=peer.USER_ID
 LEFT JOIN MESSAGES m ON m.COMPANY_ID=c.COMPANY_ID AND m.ROOM_ID=c.ROOM_ID
   AND m.SENT_AT>=c.IN_TIME AND m.STATUS IN (0,1) AND TRIM(m.CONTENT)<>''
 WHERE c.COMPANY_ID=? AND c.USER_ID=? AND c.ROOM_ID=? AND c.CHAT_MEMBER_ID=?
   AND c.OUT_TIME IS NULL AND r.ROOM_DTIME IS NULL AND u.IS_APPROVED=1
 ORDER BY m.MESSAGE_ID DESC LIMIT 5`

// 일정 판단도 본인이 볼 수 있는 메시지만 DB에서 읽는다. 브라우저가 보낸 문장은 쓰지 않는다.
const messageSql = `
 SELECT m.CONTENT AS body
 FROM CHAT_MEMBERS c
 JOIN CHAT_ROOMS r ON r.COMPANY_ID=c.COMPANY_ID AND r.ROOM_ID=c.ROOM_ID
 JOIN USERS u ON u.COMPANY_ID=c.COMPANY_ID AND u.USER_ID=c.USER_ID
 JOIN MESSAGES m ON m.COMPANY_ID=c.COMPANY_ID AND m.ROOM_ID=c.ROOM_ID
   AND m.SENT_AT>=c.IN_TIME AND m.STATUS IN (0,1)
 WHERE c.COMPANY_ID=? AND c.USER_ID=? AND c.ROOM_ID=? AND c.CHAT_MEMBER_ID=? AND m.MESSAGE_ID=?
   AND c.OUT_TIME IS NULL AND r.ROOM_DTIME IS NULL AND u.IS_APPROVED=1`

const planLabels = ['요청', '지시', '보고', '안내', '제안', '수락']
const timeEntities = ['DATE', 'TIME', 'DEADLINE']

// 한 문장 안에 시간과 업무 의도가 함께 있을 때만 일정으로 본다.
function isSchedule(analysis) {
  return analysis.some(({ labels = [], entities = [] }) =>
    !labels.includes('거절') && labels.some(label => planLabels.includes(label)) &&
    entities.some(entity => timeEntities.includes(entity.label)))
}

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
    const { roomId, membershipId, text, relation, tone, draft, revision } = req.body || {}
    if (![roomId, membershipId, revision].every(x => Number.isSafeInteger(x) && x > 0) ||
        revision >= Number.MAX_SAFE_INTEGER || revision % 2 ||
        typeof draft !== 'string' || !/^[a-f0-9]{32}$/.test(draft) ||
        encode(relation, tone) < 0 || !tones.has(tone) ||
        typeof text !== 'string' || !text.trim() || [...text].length > 700)
      return fail(422, '추천할 문장이나 설정을 확인해 주세요.')
    const draft_id = createHash('sha256').update(JSON.stringify([req.sessionID,companyId,userId,roomId,membershipId,draft])).digest('hex')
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
      // DB 관계를 확인한다. 단체방과 관계 미설정은 동료 존댓말만 허용한다.
      const code = rows[0].relationType
      if (code != null && !await schemaReady(pool)) return fail(503, '관계 설정 DB 이전이 필요해요.')
      const saved = code == null ? null : decode(code)
      if (saved ? relation !== saved.relation || tone !== saved.tone : relation !== '동료' || tone === '반말')
        return fail(422, '관계 설정을 다시 확인해 주세요.')
      const history = rows.filter(x => x.body?.trim()).reverse().map(x => ({
        speaker: x.author === userId ? 'self' : 'other', text: [...x.body].slice(-240).join('')
      }))
      pending = true
      timer = setTimeout(cancel, 60000)
      const result = await fetch(url, {method:'POST', headers, redirect:'error', signal:controller.signal,
        body:JSON.stringify({draft_id, revision, text, history, limit:5, relation:saved?.relation ?? relation, tone:tones.get(saved?.tone ?? tone)})})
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

  const judged = new Map()
  app.post('/api/ai/schedule', async (req, res) => {
    res.set('Cache-Control', 'no-store')
    const fail = (status, message) => res.status(status).json({ message })
    if (!req.session?.user) return fail(401, '다시 로그인해 주세요.')
    if (req.headers.origin && req.headers.origin !== origin) return fail(403, '접속 주소를 확인해 주세요.')
    if (!req.is('application/json')) return fail(415, 'JSON 요청이 필요해요.')
    const { companyId, userId } = req.session.user
    const { roomId, membershipId, messageId } = req.body || {}
    if (![roomId, membershipId, messageId].every(x => Number.isSafeInteger(x) && x > 0)) return fail(422, '메시지를 확인해 주세요.')
    try {
      const [[row]] = await pool.query(messageSql, [companyId, userId, roomId, membershipId, messageId])
      const text = row?.body?.trim()
      if (!text) return fail(404, '메시지를 찾을 수 없어요.')
      if ([...text].length > 700) return res.json({ schedule: false })
      // 같은 문장은 다시 분석하지 않는다.
      if (!judged.has(text)) {
        const result = await fetch(url, { method: 'POST', headers, redirect: 'error', signal: AbortSignal.timeout(20000),
          body: JSON.stringify({ draft_id: randomUUID(), revision: 2, text, history: [], limit: 0, relation: '동료', tone: '해요체' }) })
        const data = await result.json()
        if (!result.ok || !Array.isArray(data.analysis)) return fail(503, 'AI 판단을 사용할 수 없어요.')
        if (judged.size >= 500) judged.delete(judged.keys().next().value)
        judged.set(text, isSchedule(data.analysis))
      }
      return res.json({ schedule: judged.get(text) })
    } catch (error) {
      console.warn('WORKFIT AI schedule', error.cause?.code || error.code || error.name)
      return fail(503, 'AI 연결을 확인해 주세요.')
    }
  })
}
