# HotelOS Guest-Tablet frontend — multi-stage production image.
#
# Layer caching: dependencies first (cached when package.json unchanged),
# source last, so iterative source edits only re-run the bundle step.

# ---- Build stage ----------------------------------------------------------
FROM node:20-slim AS build

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

# ---- Runtime stage --------------------------------------------------------
FROM nginx:alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
