# Multi-stage production build for EventOps
# Étape 1 : Construction du Dashboard Nuxt 3 SPA
FROM node:22-alpine AS dashboard-builder
WORKDIR /app

COPY package*.json ./
COPY dashboard/package.json ./dashboard/
COPY server/package.json ./server/

RUN npm install

COPY dashboard/ ./dashboard/
RUN npm --workspace=dashboard run build

# Étape 2 : Compilation du serveur TypeScript
FROM node:22-alpine AS server-builder
WORKDIR /app

COPY package*.json ./
COPY server/package.json ./server/
COPY dashboard/package.json ./dashboard/

RUN npm install

COPY server/ ./server/
RUN npm --workspace=server run build

# Étape 3 : Image d'exécution de production minimale
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

COPY package*.json ./
COPY server/package.json ./server/

# Installation exclusive des dépendances de production
RUN npm install --omit=dev --workspace=server

# Récupération des builds compilés
COPY --from=server-builder /app/server/dist ./server/dist
COPY --from=server-builder /app/server/src/db/migrations ./server/dist/db/migrations
COPY --from=dashboard-builder /app/dashboard/dist ./dashboard/dist

WORKDIR /app/server

# Exécution sans privilèges (utilisateur « node » fourni par l'image)
USER node

EXPOSE 3000

CMD ["node", "dist/index.js"]
