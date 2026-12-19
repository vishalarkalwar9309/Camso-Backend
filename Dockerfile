# Match the tested Node major and Firebase Admin runtime requirements.
FROM node:24-alpine3.23 AS runner

WORKDIR /app

# Install openssl for Prisma binary compatibility
RUN apk add --no-cache openssl libc6-compat

# Install dependencies
COPY package*.json ./
COPY prisma ./prisma/

# Keep Sharp's musl binaries, bundled OCR data and local ZXing WASM in the runtime.
# Prune build-only Prisma CLI peers in this disposable image layer after generation.
RUN npm ci --omit=dev --include=optional && ./node_modules/.bin/prisma generate \
    && npm pkg delete devDependencies && npm prune --omit=dev --offline --ignore-scripts --no-audit \
    && node -e "require('@prisma/client'); require('sharp'); if (require('fs').existsSync('node_modules/prisma')) process.exit(1)"

RUN mkdir -p uploads && chown node:node uploads
USER node

# Copy source code
COPY src ./src

# Expose port (Cloud Run / Render dynamically injects PORT)
EXPOSE 4000

ENV NODE_ENV=production
ENV PORT=4000

# Start production server
CMD ["node", "src/server.js"]
