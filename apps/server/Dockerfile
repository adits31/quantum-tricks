# Backend Dockerfile for Cloud Run
FROM node:20-slim

# Install pnpm
RUN npm install -g pnpm

WORKDIR /app

# Copy workspace files
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages ./packages
COPY apps/server ./apps/server

# Install dependencies
RUN pnpm install --frozen-lockfile

# Build
RUN pnpm build

# Set working directory to server
WORKDIR /app/apps/server

# Expose port
EXPOSE 3000

# Start server
CMD ["node", "dist/index.js"]
