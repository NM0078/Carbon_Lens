FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir -p /app/runtime && chown node:node /app/runtime
COPY package.json ./
COPY local/ ./local/
COPY server/ ./server/
COPY src/ ./src/
COPY drizzle/ ./drizzle/
COPY web/ ./web/
USER node
ENV NODE_ENV=production CONTAINER_BIND=1 PORT=8787
EXPOSE 8787
CMD ["node","local/start.mjs"]
