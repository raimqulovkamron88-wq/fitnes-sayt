export async function api(url, method = 'GET', body) {
  const res = await fetch('/api' + url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: sessionStorage.token || '' },
    body: body && JSON.stringify(body)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || "Server bilan aloqa yo'q"), { status: res.status })
  return data
}
export async function upload(file, title) {
  const res = await fetch('/api/admin/gallery?title=' + encodeURIComponent(title || ''), {
    method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream', Authorization: sessionStorage.token || '' }, body: file })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || "Yuklab bo'lmadi"), { status: res.status })
}
// Unsplash rasmlarini kerakli o'lchamda so'raydi (tez yuklanishi uchun); o'zimiz yuklagan rasmlar o'zgarmaydi
export const sized = (u, w) => u.startsWith('https://images.unsplash.com/') ? `${u}?auto=format&fit=crop&w=${w}&q=75` : u
export const onBroken = g => e => { if (g.fallback && !e.target.src.endsWith(g.fallback)) e.target.src = g.fallback }
export const som = n => Number(n || 0).toLocaleString('ru-RU') + " so'm"
