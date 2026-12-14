FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm install --omit=dev

COPY src ./src
COPY db ./db

EXPOSE 3000
CMD ["sh", "-c", "npm run migrate && npm run seed && npm start"]
