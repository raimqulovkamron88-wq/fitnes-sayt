import express from 'express'
import http from 'http'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { Server } from 'socket.io'
import { ROOT, env } from './env.js'
import { db, save, DATA_FILE, UPLOAD_DIR } from './db.js'

// ---------- Sozlamalar (.env) ----------
const EMAIL = env('ADMIN_EMAIL', 'admin@fitnes.uz').toLowerCase()
if (!process.env.ADMIN_EMAIL) console.log('ADMIN_EMAIL berilmagan, standart email:', EMAIL)
const PLACEHOLDER = 'bu-yerga-uzun-parol-yozing' // .env.example dagi namuna parol hech qachon ishlamasin
const PASSWORD = (env('ADMIN_PASSWORD') !== PLACEHOLDER && env('ADMIN_PASSWORD')) || crypto.randomBytes(5).toString('hex')
if (!env('ADMIN_PASSWORD') || env('ADMIN_PASSWORD') === PLACEHOLDER) console.log('ADMIN_PASSWORD berilmagan, vaqtinchalik parol (har ishga tushganda yangi):', PASSWORD)
else if (PASSWORD.length < 8) console.warn('DIQQAT: ADMIN_PASSWORD juda qisqa. Kamida 8 belgi, yaxshisi uzun parol qo\'ying.')
if (!EMAIL.includes('@')) console.warn('DIQQAT: ADMIN_EMAIL email ko\'rinishida emas (masalan: admin@sayt.uz), kirish oynasi email talab qiladi.')
// Sessiya tokenlari shu kalit bilan imzolanadi; server qayta ishga tushsa ham admin chiqib ketmaydi
const SECRET = env('SESSION_SECRET') || crypto.createHash('sha256').update(`fit:${EMAIL}:${PASSWORD}`).digest('hex')
const SESSION_MS = Math.max(1, Number(env('SESSION_HOURS', '12')) || 12) * 3600000
const CARD_NUMBER = env('CARD_NUMBER').slice(0, 30)
const CARD_OWNER = env('CARD_OWNER').slice(0, 60)
const TRUST_PROXY = env('TRUST_PROXY', '1')

const app = express()
app.set('trust proxy', /^\d+$/.test(TRUST_PROXY) ? Number(TRUST_PROXY) : TRUST_PROXY === 'true' ? true : false)
const server = http.createServer(app)
const io = new Server(server)
app.use(express.json({ limit: '100kb' }))

const sign = p => crypto.createHmac('sha256', SECRET).update(p).digest('base64url')
const makeToken = () => { const p = `${Date.now() + SESSION_MS}.${crypto.randomBytes(8).toString('hex')}`; return `${p}.${sign(p)}` }
function valid(t) {
  if (typeof t !== 'string') return false
  const i = t.lastIndexOf('.')
  if (i < 0) return false
  const p = t.slice(0, i), a = Buffer.from(sign(p)), b = Buffer.from(t.slice(i + 1))
  return a.length === b.length && crypto.timingSafeEqual(a, b) && Number(p.split('.')[0]) > Date.now()
}
const hits = new Map()            // spamdan himoya
const limit = (max) => (req, res, next) => {
  const key = req.ip + req.path, now = Date.now()
  const list = (hits.get(key) || []).filter(t => now - t < 10 * 60000)
  if (list.length >= max) return res.status(429).json({ error: "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring." })
  hits.set(key, [...list, now]); next()
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.every(t => now - t > 10 * 60000)) hits.delete(k) }, 600000).unref()
io.use((s, next) => { if (valid(s.handshake.auth?.token)) s.join('admin'); next() })

const id = () => crypto.randomUUID()
const text = (v, n = 100) => String(v ?? '').trim().slice(0, n)
const money = v => Math.max(0, Math.round(Number(v) || 0))
const today = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10) // Toshkent
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v))
function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
const fail = (res, msg, code = 400) => res.status(code).json({ error: msg })
const changed = () => { save(); io.to('admin').emit('changed') }
const phoneOk = p => /^\+?\d{9,13}$/.test(p.replace(/[\s()-]/g, ''))

// ---------- Ommaviy ----------
const settings = () => ({ ...db.settings, cardNumber: db.settings.cardNumber || CARD_NUMBER, cardOwner: db.settings.cardOwner || CARD_OWNER })
app.get('/api/health', (req, res) => res.json({ ok: true }))
app.get('/api/settings', (req, res) => res.json(settings()))
app.get('/api/gallery', (req, res) => res.json(db.gallery))
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }))

const publicReviews = () => db.reviews.map(({ id, name, rating, comment, date }) => ({ id, name, rating, comment, date }))
app.get('/api/reviews', (req, res) => res.json(publicReviews()))
app.post('/api/reviews', limit(3), (req, res) => {
  const name = text(req.body?.name, 40), comment = text(req.body?.comment, 500), rating = Number(req.body?.rating)
  if (!name || !comment || ![1, 2, 3, 4, 5].includes(rating)) return fail(res, 'Ism, baho va fikringizni kiriting')
  db.reviews.unshift({ id: id(), name, comment, rating, date: today() }); changed(); io.emit('reviews')
  res.json({ ok: true })
})

app.post('/api/apply', limit(5), (req, res) => {
  const b = req.body || {}
  const a = { id: id(), firstName: text(b.firstName, 40), lastName: text(b.lastName, 40), phone: text(b.phone, 20),
    planId: text(b.planId, 20), time: text(b.time, 30), status: 'yangi', createdAt: new Date().toISOString() }
  if (!a.firstName || !a.lastName || !phoneOk(a.phone)) return fail(res, "Ism, familiya va telefon raqamini to'g'ri kiriting")
  db.applications.unshift(a); changed()
  res.json({ id: a.id })
})

// ---------- Karta orqali to'lov ----------
// Mijoz kartaga o'tkazadi va "to'lov qildim" deydi; admin pul tushganini tekshirib tasdiqlaydi.
// Summa serverda tarif narxidan olinadi (mijoz yuborgan summaga ishonilmaydi).
const planOf = a => db.settings.plans.find(p => p.id === a.planId)
app.get('/api/apply/:id/status', (req, res) => {
  const a = db.applications.find(x => x.id === req.params.id)
  if (!a) return fail(res, 'Ariza topilmadi', 404)
  const p = planOf(a)
  res.json({ status: a.status, plan: p && { title: p.title, price: p.price }, notice: a.notice && { status: a.notice.status, amount: a.notice.amount } })
})
io.on('connection', s => s.on('apply:join', v => { if (typeof v === 'string' && db.applications.some(a => a.id === v)) s.join('apply:' + v) }))
const applyChanged = a => io.to('apply:' + a.id).emit('apply')

app.post('/api/pay-notice', limit(8), (req, res) => {
  const a = db.applications.find(x => x.id === req.body?.applicationId)
  const last4 = text(req.body?.last4, 4)
  if (!a) return fail(res, 'Ariza topilmadi', 404)
  const plan = planOf(a)
  if (!plan) return fail(res, "Tarif topilmadi, admin bilan bog'laning")
  if (a.status === 'rad etildi') return fail(res, 'Ariza rad etilgan')
  if (a.notice?.status === 'kutilmoqda' || a.notice?.status === 'tasdiqlandi') return fail(res, "To'lov haqidagi xabar allaqachon yuborilgan")
  if (!/^\d{4}$/.test(last4)) return fail(res, "Kartangizning oxirgi 4 raqamini kiriting")
  a.notice = { amount: plan.price, last4, at: new Date().toISOString(), status: 'kutilmoqda' }
  changed(); applyChanged(a)
  res.json({ ok: true })
})

// ---------- Chat: har bir suhbat maxfiy kalit bilan ochiladi ----------
const findChat = key => typeof key === 'string' && key ? db.chats.find(c => c.key === key) : null
const chatChanged = c => { changed(); io.to('chat:' + c.id).emit('chat') }
function addMessage(c, from, value) {
  c.messages = [...c.messages, { from, text: value, at: new Date().toISOString() }].slice(-200)
  c.updatedAt = new Date().toISOString()
  if (from === 'user') c.unread += 1; else c.unread = 0
  db.chats = [c, ...db.chats.filter(x => x !== c)]
}
io.on('connection', s => s.on('chat:join', key => { const c = findChat(key); if (c) s.join('chat:' + c.id) }))

app.post('/api/chat/start', limit(3), (req, res) => {
  const name = text(req.body?.name, 40), message = text(req.body?.text, 1000)
  if (!name || !message) return fail(res, 'Ism va xabaringizni yozing')
  const c = { id: id(), key: crypto.randomBytes(24).toString('hex'), name, phone: text(req.body?.phone, 20), messages: [], unread: 0 }
  addMessage(c, 'user', message); chatChanged(c)
  res.json({ key: c.key })
})
app.post('/api/chat/history', (req, res) => {
  const c = findChat(req.body?.key)
  return c ? res.json({ messages: c.messages }) : fail(res, 'Suhbat topilmadi', 404)
})
app.post('/api/chat/send', limit(40), (req, res) => {
  const c = findChat(req.body?.key), message = text(req.body?.text, 1000)
  if (!c) return fail(res, 'Suhbat topilmadi', 404)
  if (!message) return fail(res, 'Xabar yozing')
  addMessage(c, 'user', message); chatChanged(c)
  res.json({ ok: true })
})

app.post('/api/login', limit(10), (req, res) => {
  const hash = v => crypto.createHash('sha256').update(String(v ?? '')).digest()
  const emailOk = crypto.timingSafeEqual(hash(String(req.body?.email ?? '').trim().toLowerCase()), hash(EMAIL))
  const passOk = crypto.timingSafeEqual(hash(req.body?.password), hash(PASSWORD))
  if (!emailOk || !passOk) return fail(res, "Email yoki parol noto'g'ri", 401)
  hits.delete(req.ip + req.path) // to'g'ri kirgach urinishlar hisobi tozalanadi
  res.json({ token: makeToken(), email: EMAIL })
})

// ---------- Admin ----------
const admin = express.Router()
admin.use((req, res, next) => valid(req.headers.authorization) ? next() : fail(res, 'Qayta kiring', 401))
admin.get('/data', (req, res) => res.json({ ...db, settings: settings(), chats: db.chats.map(({ key, ...c }) => c), today: today(), adminEmail: EMAIL }))
admin.get('/backup', (req, res) => {
  res.setHeader('Content-Disposition', `attachment; filename="fitnes-zaxira-${today()}.json"`)
  res.type('json').send(fs.readFileSync(DATA_FILE))
})

function addMember(b) {
  const plan = db.settings.plans.find(p => p.id === b.planId)
  const firstName = text(b.firstName, 40), lastName = text(b.lastName, 40), phone = text(b.phone, 20)
  if (!firstName || !lastName || !phoneOk(phone) || !plan) return null
  const joinedAt = isDate(b.joinedAt) ? b.joinedAt : today()
  const m = { id: id(), firstName, lastName, phone, note: text(b.note, 200), time: text(b.time, 30), joinedAt,
    planTitle: plan.title, expiresAt: addMonths(joinedAt, plan.months), charged: plan.price }
  db.members.unshift(m)
  return m
}
const addPayment = (m, amount, method) => db.payments.unshift({ id: id(), memberId: m.id,
  name: `${m.firstName} ${m.lastName}`, amount, method: text(method, 20) || 'Naqd', date: today() })

admin.post('/members', (req, res) => {
  const m = addMember(req.body || {})
  if (!m) return fail(res, "Ma'lumotlarni to'liq kiriting")
  if (money(req.body.paid)) addPayment(m, money(req.body.paid), req.body.method)
  changed(); res.json(m)
})
admin.put('/members/:id', (req, res) => {
  const m = db.members.find(x => x.id === req.params.id)
  if (!m) return fail(res, "A'zo topilmadi", 404)
  const b = req.body || {}
  if (!text(b.firstName) || !text(b.lastName) || !phoneOk(text(b.phone, 20))) return fail(res, "Ism, familiya, telefonni tekshiring")
  Object.assign(m, { firstName: text(b.firstName, 40), lastName: text(b.lastName, 40), phone: text(b.phone, 20), note: text(b.note, 200),
    joinedAt: isDate(b.joinedAt) ? b.joinedAt : m.joinedAt, expiresAt: isDate(b.expiresAt) ? b.expiresAt : m.expiresAt, charged: money(b.charged) })
  changed(); res.json(m)
})
admin.post('/members/:id/pay', (req, res) => {
  const m = db.members.find(x => x.id === req.params.id)
  if (!m || !money(req.body?.amount)) return fail(res, 'Summani kiriting')
  addPayment(m, money(req.body.amount), req.body.method); changed(); res.json({ ok: true })
})
admin.post('/members/:id/renew', (req, res) => {
  const m = db.members.find(x => x.id === req.params.id)
  const plan = db.settings.plans.find(p => p.id === req.body?.planId)
  if (!m || !plan) return fail(res, 'Tarifni tanlang')
  m.expiresAt = addMonths(m.expiresAt > today() ? m.expiresAt : today(), plan.months)
  m.charged += plan.price; m.planTitle = plan.title
  changed(); res.json(m)
})

admin.post('/applications/:id/accept', (req, res) => {
  const a = db.applications.find(x => x.id === req.params.id)
  if (!a || a.status === 'qabul qilindi') return fail(res, 'Ariza topilmadi yoki allaqachon qabul qilingan')
  const m = addMember({ ...a, planId: req.body?.planId || a.planId })
  if (!m) return fail(res, 'Tarifni tanlang')
  if (money(req.body?.paid)) {
    addPayment(m, money(req.body.paid), 'Karta')
    if (a.notice?.status === 'kutilmoqda') a.notice.status = 'tasdiqlandi'
  }
  a.status = 'qabul qilindi'; a.memberId = m.id
  changed(); applyChanged(a); res.json(m)
})
// Mijoz yuborgan "to'lov qildim" xabarini tasdiqlash: a'zo bo'lmasa yaratadi va to'lovni yozadi
admin.post('/applications/:id/confirm-payment', (req, res) => {
  const a = db.applications.find(x => x.id === req.params.id)
  if (!a || a.notice?.status !== 'kutilmoqda') return fail(res, "Tasdiqlanadigan to'lov yo'q")
  const amount = money(req.body?.amount) || a.notice.amount
  let m = db.members.find(x => x.id === a.memberId)
  if (!m) {
    m = addMember({ ...a, planId: req.body?.planId || a.planId })
    if (!m) return fail(res, 'Tarifni tanlang')
    a.memberId = m.id; a.status = 'qabul qilindi'
  }
  addPayment(m, amount, 'Karta')
  Object.assign(a.notice, { status: 'tasdiqlandi', confirmedAt: new Date().toISOString() })
  changed(); applyChanged(a); res.json(m)
})
admin.post('/applications/:id/reject-payment', (req, res) => {
  const a = db.applications.find(x => x.id === req.params.id)
  if (!a || a.notice?.status !== 'kutilmoqda') return fail(res, "Rad etiladigan to'lov yo'q")
  a.notice.status = 'rad etildi'
  changed(); applyChanged(a); res.json({ ok: true })
})
admin.post('/applications/:id/status', (req, res) => {
  const a = db.applications.find(x => x.id === req.params.id)
  if (!a || !["bog'lanildi", 'rad etildi'].includes(req.body?.status)) return fail(res, "Noto'g'ri so'rov")
  a.status = req.body.status; changed(); applyChanged(a); res.json(a)
})

admin.post('/expenses', (req, res) => {
  const title = text(req.body?.title), amount = money(req.body?.amount)
  if (!title || !amount) return fail(res, 'Nomi va summani kiriting')
  db.expenses.unshift({ id: id(), title, amount, date: today() }); changed(); res.json({ ok: true })
})
admin.post('/chats/:id/reply', (req, res) => {
  const c = db.chats.find(x => x.id === req.params.id), message = text(req.body?.text, 1000)
  if (!c || !message) return fail(res, 'Xabar yozing')
  addMessage(c, 'admin', message); chatChanged(c); res.json({ ok: true })
})
admin.post('/chats/:id/read', (req, res) => {
  const c = db.chats.find(x => x.id === req.params.id)
  if (c?.unread) { c.unread = 0; changed() }
  res.json({ ok: true })
})
// Galereya: rasm to'g'ridan-to'g'ri yuboriladi (jpg, png, webp; 6 MB gacha)
const IMAGE_TYPES = [['jpg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['png', b => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))],
  ['webp', b => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP']]
admin.post('/gallery', express.raw({ type: 'image/*', limit: '6mb' }), (req, res) => {
  const buf = req.body
  const ext = Buffer.isBuffer(buf) && buf.length > 12 ? IMAGE_TYPES.find(([, ok]) => ok(buf))?.[0] : null
  if (!ext) return fail(res, "Faqat JPG, PNG yoki WEBP rasm yuklash mumkin (6 MB gacha)")
  if (db.gallery.length >= 30) return fail(res, "Rasmlar soni 30 tadan oshmasin, ba'zilarini o'chiring")
  const gid = id()
  fs.writeFileSync(path.join(UPLOAD_DIR, `${gid}.${ext}`), buf)
  db.gallery.push({ id: gid, src: `/uploads/${gid}.${ext}`, title: text(req.query.title, 60) })
  changed(); io.emit('gallery'); res.json({ ok: true })
})
admin.put('/gallery/:id', (req, res) => {
  const g = db.gallery.find(x => x.id === req.params.id)
  if (!g) return fail(res, 'Rasm topilmadi', 404)
  g.title = text(req.body?.title, 60); changed(); io.emit('gallery'); res.json(g)
})
admin.delete('/gallery/:id', (req, res) => {
  const g = db.gallery.find(x => x.id === req.params.id)
  if (g?.src.startsWith('/uploads/')) fs.rmSync(path.join(UPLOAD_DIR, path.basename(g.src)), { force: true })
  db.gallery = db.gallery.filter(x => x.id !== req.params.id)
  changed(); io.emit('gallery'); res.json({ ok: true })
})
for (const key of ['members', 'applications', 'payments', 'expenses', 'reviews', 'chats'])
  admin.delete(`/${key}/:id`, (req, res) => {
    db[key] = db[key].filter(x => x.id !== req.params.id) // to'lovlar tarixi a'zo o'chsa ham qoladi
    changed(); if (key === 'reviews') io.emit('reviews'); if (key === 'chats') io.to('chat:' + req.params.id).emit('chat'); res.json({ ok: true })
  })

admin.put('/settings', (req, res) => {
  const b = req.body || {}, s = db.settings
  for (const k of ['name', 'slogan', 'address', 'mapQuery', 'phone', 'hours', 'enroll', 'duration', 'cardNumber', 'cardOwner', 'telegram', 'instagram'])
    if (k in b) s[k] = text(b[k], 300)
  if (Array.isArray(b.amenities)) s.amenities = b.amenities.map(x => text(x, 60)).filter(Boolean).slice(0, 20)
  if (Array.isArray(b.plans)) s.plans = b.plans.slice(0, 8).map(p => ({ id: text(p.id, 20), title: text(p.title, 30), months: Math.max(1, money(p.months)), price: money(p.price) }))
  changed(); io.emit('settings'); res.json(settings())
})
app.use('/api/admin', admin)

const dist = path.join(ROOT, 'dist')
const indexHtml = path.join(dist, 'index.html')
app.use('/api', (req, res) => fail(res, 'Bunday API yo\'q', 404))
app.use(express.static(dist))
app.get(/^(?!\/socket\.io).*/, (req, res) => fs.existsSync(indexHtml) ? res.sendFile(indexHtml)
  : res.status(503).type('text').send("Sayt hali build qilinmagan. Serverda `npm run build` buyrug'ini ishga tushiring (README ga qarang)."))
app.use((err, req, res, next) => {
  if (err?.status === 413) return fail(res, 'Rasm hajmi 6 MB dan oshmasin', 413)
  if (err?.type === 'entity.parse.failed' || err?.status === 400) return fail(res, "Noto'g'ri so'rov")
  console.error(err); fail(res, 'Server xatosi', 500)
})
const PORT = process.env.PORT || 4000
server.listen(PORT, () => console.log(`Server: http://localhost:${PORT}`))
