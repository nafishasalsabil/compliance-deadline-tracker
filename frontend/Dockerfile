FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

# Copy source (will be overridden by bind mount in dev)
COPY . .

EXPOSE 5173

