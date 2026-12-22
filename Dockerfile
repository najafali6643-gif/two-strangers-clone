FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/package.json
COPY server/package.json ./server/package.json
COPY web/package.json ./web/package.json
RUN npm ci --omit=dev=false
COPY shared ./shared
COPY server ./server
COPY tsconfig*.json ./
RUN npm run build -w shared
EXPOSE 3001
ENV PORT=3001
CMD ["npm", "run", "start", "-w", "server"]
