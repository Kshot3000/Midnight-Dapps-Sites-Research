FROM node:24-bookworm-slim
WORKDIR /opt/nightsage
COPY sites/nightsage/index.html sites/nightsage/nightsage.css sites/nightsage/
COPY apps/nightsage/design/index.html apps/nightsage/design/studio.css apps/nightsage/design/studio.mjs apps/nightsage/design/
COPY apps/nightsage/cloud/server.mjs apps/nightsage/cloud/cloud.mjs apps/nightsage/cloud/cloud.css apps/nightsage/cloud/index.html apps/nightsage/cloud/
ENV HOST=0.0.0.0 PORT=4176
EXPOSE 4176
USER node
CMD ["node", "apps/nightsage/cloud/server.mjs"]
