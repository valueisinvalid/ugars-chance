FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY build.cjs ./
COPY src ./src
COPY static ./static
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json server.js ./
COPY backend ./backend
RUN mkdir /data && chown node:node /data
ENV DATABASE_PATH=/data/library.sqlite
VOLUME ["/data"]
COPY src/publishers.js src/annotations.js ./src/
COPY --from=build /app/dist/web ./dist/web
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/status').then(r=>process.exit(r.ok?0:1))"
CMD ["node","server.js"]
