# Construction multi-étapes d'EventOps
# Étape 1 : console Nuxt (fichiers statiques)
FROM node:24-alpine AS dashboard-builder
WORKDIR /app

COPY package*.json ./
COPY dashboard/package.json ./dashboard/
COPY server/package.json ./server/

# --ignore-scripts : « nuxt prepare » a besoin des sources, copiées ensuite
RUN npm ci --workspace=dashboard --ignore-scripts

COPY dashboard/ ./dashboard/
RUN npm --workspace=dashboard run build

# Étape 2 : compilation du moteur TypeScript
FROM node:24-alpine AS server-builder
WORKDIR /app

COPY package*.json ./
COPY server/package.json ./server/
COPY dashboard/package.json ./dashboard/

RUN npm ci --workspace=server --ignore-scripts

COPY server/ ./server/
RUN npm --workspace=server run build

# Étape 3 : image d'exécution, dépendances de production du moteur uniquement
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

COPY package*.json ./
COPY server/package.json ./server/
COPY dashboard/package.json ./dashboard/

RUN npm ci --omit=dev --workspace=server --ignore-scripts && npm cache clean --force

COPY --from=server-builder /app/server/dist ./server/dist
COPY --from=dashboard-builder /app/dashboard/dist ./dashboard/dist

WORKDIR /app/server

# Exécution sans privilèges (utilisateur « node » fourni par l'image)
USER node

EXPOSE 3000

CMD ["node", "dist/index.js"]
