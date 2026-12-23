FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js ai.js ./
COPY public ./public
ENV NODE_ENV=production DATA=/data
VOLUME /data
EXPOSE 3000
CMD ["npm","start"]
