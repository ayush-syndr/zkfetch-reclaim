# Build stage
FROM node:20-slim AS builder

WORKDIR /app

# Copy package files and tsconfig
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm ci

# Download circuits required by @reclaimprotocol/zk-fetch
RUN npm run download:circuits

# Copy source
COPY index.ts ./

# (Optional) build TS → JS
RUN npm run build || true

# Runtime stage
FROM node:20-slim

WORKDIR /app

# Copy package files and tsconfig
COPY package*.json ./
COPY tsconfig.json ./

# Install runtime deps
RUN npm ci

# Copy circuits and source from builder
COPY --from=builder /app/node_modules/@reclaimprotocol/zk-fetch ./node_modules/@reclaimprotocol/zk-fetch
COPY index.ts ./

# Env vars for your app (PORT should be set when running standalone)
ENV SOCKET_PATH=/tmp/zkfetch.sock
ENV GETH_RPC_URL=https://eth.llamarpc.com

# Create socket dir (if you still use Unix socket internally)
RUN mkdir -p /tmp && chmod 777 /tmp

EXPOSE 8080

# Run the Express server
CMD ["npx", "ts-node", "index.ts"]

