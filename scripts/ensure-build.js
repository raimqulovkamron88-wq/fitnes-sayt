// `npm start` dan oldin ishlaydi: dist papkasi yo'q bo'lsa (masalan, hostingga faqat kod yuklangan) saytni o'zi build qiladi
import fs from 'fs'
import path from 'path'
import { execSync } from 'child_process'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) {
  console.log('dist topilmadi, sayt build qilinmoqda…')
  execSync('npx --no-install vite build', { cwd: root, stdio: 'inherit' })
}
