# Fitnes sayt

Kerak: **Node.js 20** yoki yangiroq.

---

## 1. Kompyuterda ishga tushirish

```bash
npm install
cp .env.example .env
```

`.env` faylini ochib `ADMIN_EMAIL` va `ADMIN_PASSWORD` ni o‘zingiznikiga o‘zgartiring.

```bash
npm run dev
```

- Sayt: http://localhost:5173  
- Admin: http://localhost:5173/#/admin  

---

## 2. Internetga joylash (Deploy)

**Muhim:** Bu oddiy statik sayt emas. Node.js serveri kerak (API, chat, baza).

| Hosting          | Ishlaydimi? | Izoh                          |
|------------------|-------------|-------------------------------|
| **Vercel**       | ❌          | Server yo‘q, 404 chiqadi      |
| **Netlify**      | ❌          | Server yo‘q                   |
| **GitHub Pages** | ❌          | Faqat statik                  |
| **Render**       | ✅          | Eng oson (tavsiya)            |
| **Railway**      | ✅          | Yaxshi                        |
| **VPS / Docker** | ✅          | To‘liq nazorat                |

### A) Render.com (tavsiya etiladi)

1. Loyihani **GitHub**ga yuklang.
2. [render.com](https://render.com) → **New** → **Blueprint** (yoki Web Service).
3. Repozitoriyani tanlang. `render.yaml` borligi uchun sozlamalar avtomatik chiqadi.
4. **Environment Variables** ga quyidagilarni yozing:

| Kalit            | Qiymat misoli                  | Majburiy? |
|------------------|--------------------------------|-----------|
| `ADMIN_EMAIL`    | `admin@sizningsayt.uz`         | Ha        |
| `ADMIN_PASSWORD` | uzun va murakkab parol         | Ha        |
| `SESSION_SECRET` | (bo‘sh qoldirsangiz avtomatik) | Yo‘q      |
| `CARD_NUMBER`    | `8600 1234 5678 9012`          | Yo‘q      |
| `CARD_OWNER`     | `ALISHER VALIYEV`              | Yo‘q      |
| `TRUST_PROXY`    | `1`                            | Ha        |

5. **Deploy** tugmasini bosing.

Tayyor bo‘lgach tekshiring:
```
https://sizning-saytingiz.onrender.com/api/health
```
`{"ok":true}` chiqsa hamma narsa ishlayapti.

> **Eslatma (bepul tarif):** Render bepulda server 15 daqiqa ishlamasa uxlab qoladi. Keyinroq “Disk” qo‘shib `DATA_DIR=/var/data` qilib qo‘ying — ma’lumotlar o‘chib ketmaydi.

### B) Railway.app

1. GitHub’ga yuklang.
2. Railway → New Project → Deploy from GitHub.
3. Environment Variables ni qo‘ying (yuqoridagi jadval).
4. Start Command: `npm start`

### C) Docker (VPS)

```bash
docker build -t fitnes-sayt .
docker run -d -p 4000:4000 \
  -e ADMIN_EMAIL=admin@sizningsayt.uz \
  -e ADMIN_PASSWORD=sizning-parolingiz \
  -v $(pwd)/data:/app/data \
  fitnes-sayt
```

---

## 3. Birinchi ishlar

1. Admin panelga kiring (`/#/admin`).
2. **Sozlamalar** → klub nomi, manzil, telefon, narxlar, karta raqamini o‘zingiznikiga almashtiring.
3. **Galereya** → o‘z zalingiz suratlarini yuklang.

---

## 4. Karta to‘lovi qanday ishlaydi

1. Mijoz ariza qoldiradi va “Karta orqali to‘lash”ni bosadi.
2. Sizning kartangizni ko‘radi, pul o‘tkazadi va “To‘lov qildim” deb yozadi.
3. Admin → **Arizalar** da “To‘lovni tasdiqlash” tugmasi chiqadi.
4. Bank ilovangizda pul tushganini tekshirib tasdiqlaysiz → mijoz a’zo bo‘ladi.

---

## 5. Foydali buyruqlar

| Buyruq              | Nima qiladi                          |
|---------------------|--------------------------------------|
| `npm run dev`       | Lokal ishlab chiqish (frontend+backend) |
| `npm run build`     | Frontendni `dist/` ga yig‘adi        |
| `npm start`         | Production server (port 4000)        |

---

## 6. Muammo bo‘lsa

- Sahifa ochilmayapti → `https://saytingiz/api/health` ni tekshiring.
- “Server bilan aloqa yo‘q” → server ishlamayapti yoki Vercel/Netlify’da joylashgansiz.
- Ma’lumotlar o‘chib ketadi → doimiy disk (`DATA_DIR`) yo‘q.
# fitnes-sayt
