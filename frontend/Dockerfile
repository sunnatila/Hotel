# HotelOS frontend — multi-stage production image.
#
# Layer caching: dependencies are installed in their own layer, before the
# source is copied. Docker reuses that layer as long as package.json (and the
# lockfile) are unchanged, so source-only edits skip `npm install` entirely
# and only re-run the build step.

# ---- Build stage ----------------------------------------------------------
FROM node:20-slim AS build

WORKDIR /app

# Dependency layer — cached unless the package manifest changes.
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

# Compile the production bundle.
COPY . .
RUN npm run build

# ---- Runtime stage --------------------------------------------------------
# The final image is just nginx + static assets — no Node.js, no node_modules.
FROM nginx:alpine AS runtime

# SPA-aware nginx config (history-API fallback to index.html).
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Ship only the compiled assets.
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
