# Stage 1: Build the React application
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

ARG VITE_AZURE_TENANT_ID=14cd626f-3b98-4985-b48f-f1c584fe76a3
ARG VITE_AZURE_CLIENT_ID=b99cea36-d590-419f-a2c0-47044357a4f0
ARG VITE_LMS_URL=https://lms.oryfolks.com
ENV VITE_AZURE_TENANT_ID=$VITE_AZURE_TENANT_ID
ENV VITE_AZURE_CLIENT_ID=$VITE_AZURE_CLIENT_ID
ENV VITE_LMS_URL=$VITE_LMS_URL

RUN npm run build

# Stage 2: Serve the application using Nginx
FROM nginx:stable-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
