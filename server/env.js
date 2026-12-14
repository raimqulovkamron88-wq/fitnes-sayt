// .env faylini o'qiydi (Node versiyasidan qat'i nazar). Hosting panelidagi
// "Environment variables" har doim .env faylidan ustun turadi.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = path.join(ROOT, '.env')

if (fs.existsSync(file)) {
  for (const line of fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    let v = m[2].trim()
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1)
    else v = v.replace(/\s+#.*$/, '') // "KALIT=qiymat # izoh"
    if (!(m[1] in process.env)) process.env[m[1]] = v
  }
}

export const env = (name, fallback = '') => (process.env[name] ?? '').trim() || fallback
