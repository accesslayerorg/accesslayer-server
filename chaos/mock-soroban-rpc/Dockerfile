# Keep NODE_VERSION in sync with the major version in .nvmrc
ARG NODE_VERSION=20
FROM node:${NODE_VERSION}-alpine
WORKDIR /app
COPY chaos/mock-soroban-rpc/server.mjs .
EXPOSE 8080
CMD ["node","server.mjs"]
