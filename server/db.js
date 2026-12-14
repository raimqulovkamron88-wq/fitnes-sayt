import fs from 'fs'
import path from 'path'
import { ROOT, env } from './env.js'

// Doimiy diskli hostingda DATA_DIR ni shu diskka yo'naltiring (.env.example ga qarang)
const dir = path.resolve(ROOT, env('DATA_DIR', 'data'))
const file = path.join(dir, 'db.json')
const initial = {
  settings: {
    name: 'IRON PULSE',
    slogan: "Bahonalarni eshik ortida qoldiring",
    address: "Toshkent, manzilni admin panelda kiriting",
    mapQuery: 'Toshkent',
    phone: '+998 90 000 00 00',
    hours: 'Dushanba–Shanba: 06:00–23:00, Yakshanba: 08:00–20:00',
    enroll: "Istalgan kuni yozilishingiz mumkin. Oylik muddat boshlagan kuningizdan hisoblanadi.",
    duration: "Bir mashg'ulot 1–1,5 soat. Haftasiga 3–4 marta tavsiya etiladi.",
    cardNumber: '',
    cardOwner: '',
    telegram: '',
    instagram: '',
    amenities: ['Trenajyor zali', 'Kardio zona', 'Erkin vazn zonasi', 'Shaxsiy murabbiy', 'Dush va kiyinish xonasi', 'Shaxsiy shkafchalar'],
    plans: [
      { id: 'm1', title: '1 oy', months: 1, price: 300000 },
      { id: 'm3', title: '3 oy', months: 3, price: 800000 },
      { id: 'm6', title: '6 oy', months: 6, price: 1500000 },
      { id: 'm12', title: '12 oy', months: 12, price: 2700000 }
    ]
  },
  applications: [], members: [], payments: [], expenses: [], reviews: [], chats: []
}
fs.mkdirSync(dir, { recursive: true })

function load() {
  if (!fs.existsSync(file)) return structuredClone(initial)
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) }
  catch (e) {
    // Buzilgan fayl serverni to'xtatmasin: nusxasi saqlanadi, sayt bo'sh baza bilan ochiladi
    const bad = path.join(dir, `db.buzilgan-${Date.now()}.json`)
    fs.renameSync(file, bad)
    console.error(`DIQQAT: db.json o'qilmadi (${e.message}). Eski fayl ${bad} ga ko'chirildi.`)
    return structuredClone(initial)
  }
}

export const db = load()
db.settings = { ...initial.settings, ...db.settings } // yangi maydonlar eski bazaga qo'shiladi
for (const k of ['applications', 'members', 'payments', 'expenses', 'reviews', 'chats']) db[k] ||= []

const SAMPLES = [ // namunaviy haqiqiy suratlar (Unsplash, bepul litsenziya); admin panelda o'chirib, o'zingiznikini yuklang
  { id: 'g1', src: 'https://images.unsplash.com/photo-1728486145245-d4cb0c9c3470', title: "Zamonaviy trenajyor zali", credit: 'Ambitious Studio | Rick Barrett', fallback: '/gallery/trenajyor.svg' },
  { id: 'g2', src: 'https://images.unsplash.com/photo-1775993167571-cd1ff4cadada', title: "Kardio zona", credit: 'Palak Pitroda', fallback: '/gallery/kardio.svg' },
  { id: 'g3', src: 'https://images.unsplash.com/photo-1775993699105-4d18bcac7e54', title: "Gantellar va erkin vazn", credit: 'Palak Pitroda', fallback: '/gallery/erkin-vazn.svg' },
  { id: 'g4', src: 'https://images.unsplash.com/photo-1635367216109-aa3353c0c22e', title: "Yoga va cho'zilish", credit: 'Cole Keister', fallback: '/gallery/yoga.svg' },
  { id: 'g5', src: 'https://images.unsplash.com/photo-1785441309938-c7ab7e58b9ad', title: "Boks mashg'ulotlari", credit: 'Pete Alexopoulos', fallback: '/gallery/boks.svg' },
  { id: 'g6', src: 'https://images.unsplash.com/photo-1758875569399-99a7d80ace43', title: "Shaxsiy murabbiy bilan", credit: 'Vitaly Gariev', fallback: '/gallery/murabbiy.svg' }
]
db.gallery ??= SAMPLES
// avvalgi versiyadagi chizma namunalar bo'lsa, haqiqiy suratlarga almashtiriladi
for (const g of db.gallery) { const n = SAMPLES.find(x => x.id === g.id); if (n && g.src.endsWith('.svg')) Object.assign(g, n) }

for (const a of db.applications) if (a.notice && !a.notice.status) a.notice.status = a.status === 'qabul qilindi' ? 'tasdiqlandi' : 'kutilmoqda' // eski yozuvlar

export function save() {
  fs.writeFileSync(file + '.tmp', JSON.stringify(db, null, 2))
  fs.renameSync(file + '.tmp', file)
}
save()
export const DATA_FILE = file
export const UPLOAD_DIR = path.join(dir, 'uploads')
fs.mkdirSync(UPLOAD_DIR, { recursive: true })
