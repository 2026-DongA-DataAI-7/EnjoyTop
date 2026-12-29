require('dotenv').config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const FileStore = require('session-file-store')(session);

const authRouter = require('./routes/auth');

const app = express();
const server = require('node:http').createServer(app);
const attachChat = require('./chatSocket');
const pool = require('./config/database');
const lan = process.argv[2] === '--lan';
const lanIp = process.argv[3];
const port = Number(process.env.PORT || (lan ? 5173 : 3000));
if (lan && (!require('node:net').isIPv4(lanIp) || !/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(lanIp))) {
  throw new Error('사용법: npm run lan -- <이 PC의 사설 IPv4 주소>');
}
const origin = lan ? 'http://' + lanIp + ':' + port : process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
const shared = !lan && process.env.WORKFIT_SHARE === '1';
if (shared) {
  if (!origin.startsWith('https://') || !process.env.SESSION_SECRET) {
    throw new Error('공유 모드에는 HTTPS FRONTEND_ORIGIN 및 SESSION_SECRET이 필요합니다.');
  }
  app.set('trust proxy', 'loopback');
}
if (lan || shared) {
  if (!require('node:fs').existsSync(require('node:path').resolve(__dirname, '../frontend/dist/index.html'))) {
    throw new Error('frontend 폴더에서 npm run build를 먼저 실행해 주세요.');
  }
  app.disable('x-powered-by');
  const host = new URL(origin).host;
  const counts = new Map();
  setInterval(() => counts.clear(), 60_000).unref();
  app.use((req, res, next) => {
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin)) {
      return res.sendStatus(403);
    }
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Frame-Options', 'DENY');
    res.set('Referrer-Policy', 'same-origin');
    next();
  });
  app.use('/auth', (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    const client = shared ? req.headers['cf-connecting-ip'] || req.ip : req.ip;
    const hits = (counts.get(client) || 0) + 1;
    counts.set(client, hits);
    if (hits > 45) return res.status(429).json({ message: '잠시 후 다시 시도해 주세요.' });
    next();
  });
  app.use(express.static(require('node:path').resolve(__dirname, '../frontend/dist')));
}

// React(5173)에서 쿠키 세션을 쓸 수 있게 허용
app.use(cors({
  origin,
  credentials: true,
}));

app.use(express.urlencoded({ extended: true }));
app.use('/api/profile', express.json({ limit: '256kb' }));
app.use('/api/admin/logo', express.json({ limit: '512kb' }));
app.use(express.json());
app.use(cookieParser());

const sessionMiddleware = session({
  store: new FileStore({ path: './sessions' }),
  secret: process.env.SESSION_SECRET || (lan ? require('node:crypto').randomBytes(32).toString('hex') : 'workfit-dev-secret'),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: shared,
    maxAge: 1000 * 60 * 60 * 24,
  },
});
app.use(sessionMiddleware);
app.use('/auth', authRouter);
require('./routes/ai')(app, pool, origin);
require('./routes/boards')(app, pool, origin);
require('./routes/relations')(app, pool, origin);
require('./routes/schedules')(app, pool, origin);
require('./routes/profile')(app, pool, origin);
require('./routes/admin')(app, pool, origin);
attachChat(server, app, sessionMiddleware, pool, origin);

server.listen(port, lan ? lanIp : shared ? '127.0.0.1' : undefined, () => {
  if (lan) console.log('WORKFIT LAN', origin);
  console.log(server.address().port + '번 포트에서 서버 열림');
});
