# b-omnibox – Cloud Run
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY integrate/package*.json integrate/
COPY mobile/package*.json mobile/
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY . .
ARG GIT_COMMIT=""
ENV GIT_COMMIT=$GIT_COMMIT
EXPOSE 8080
USER node
CMD ["node", "index.js"]
