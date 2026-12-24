FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY public ./public

ENV NODE_ENV=production
ENV PORT=8080
ENV DB_PATH=/app/data/platonik.db

RUN mkdir -p /app/data

EXPOSE 8080

CMD ["npm", "start"]
