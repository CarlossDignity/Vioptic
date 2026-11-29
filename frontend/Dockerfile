# Created by Vioniqa
FROM node:22-alpine AS builder
LABEL maintainer="Vioniqa" developer="Vioniqa"

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:1.27-alpine
LABEL maintainer="Vioniqa" developer="Vioniqa"

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
