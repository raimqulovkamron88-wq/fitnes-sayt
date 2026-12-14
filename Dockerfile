# Oddiy Dockerfile — VPS yoki Railway/Docker hostlarda ishlatish mumkin
FROM node:20-alpine

WORKDIR /app

# Faqat package fayllarini avval ko'chiramiz (cache uchun)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Qolgan kod
COPY . .

# Frontendni build qilamiz
RUN npm run build

# Ma'lumotlar papkasi
RUN mkdir -p data/uploads

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

CMD ["npm", "start"]
