FROM node:22-alpine AS build
WORKDIR /app
# Backend URL is baked in at build time (one image per environment).
# In Azure: docker build --build-arg VITE_API_BASE_URL=https://<backend-fqdn> .
ARG VITE_API_BASE_URL=http://localhost:4000
COPY package*.json ./
RUN npm ci
COPY . .
RUN VITE_API_BASE_URL=$VITE_API_BASE_URL npm run build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
