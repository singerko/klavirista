FROM docker.io/library/node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY vendor/ vendor/
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json ./
COPY public/ public/
COPY src/ src/
COPY klavir/ klavir/
COPY tools/ tools/
COPY tests/ tests/
RUN npm test && npm run build

FROM mcr.microsoft.com/playwright/python:v1.58.0-noble
WORKDIR /app
RUN python -m pip install --no-cache-dir playwright==1.58.0
COPY --from=build /app/dist/ dist/
COPY --from=build /app/klavir/examples/ klavir/examples/
COPY tests/browser.py tests/offline.py tests/
CMD ["sh", "-c", "python tests/offline.py && python tests/browser.py"]
