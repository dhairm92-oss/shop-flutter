# The shop server (apps/backend). Build from the shop-flutter folder:  docker build -f deploy/Dockerfile .
FROM node:20-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY apps/backend/package.json ./
RUN npm install
COPY apps/backend/tsconfig.json ./
COPY apps/backend/prisma ./prisma
COPY apps/backend/src ./src
COPY apps/backend/public ./public
RUN npx prisma generate && npm run build
ENV NODE_ENV=production PORT=4000 DATABASE_URL=file:/data/shop.db
EXPOSE 4000
# the tables are created or updated on every start, then the server starts
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/index.js"]
