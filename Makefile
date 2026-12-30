.DEFAULT_GOAL := help
.DELETE_ON_ERROR:

PORT ?= 8080
DEV_PORT ?= 5173
PYTHON ?= python3
IMAGE ?= localhost/klavirista-tests:local
SOURCES := index.html tsconfig.json package.json package-lock.json tools/standalone.mjs \
           klavir/piano.schema.json klavir/starter/timeline.ts klavir/examples/valcik.piano.json \
           $(wildcard src/* public/*)
DEPS := node_modules/.klavir-installed
RELEASE_DIR ?= release
RELEASE_VERSION := $(shell git describe --always --dirty 2>/dev/null || date +%Y%m%d)
RELEASE_ZIP := $(RELEASE_DIR)/klavirista-web-$(RELEASE_VERSION).zip
WEB_FILES := index.html assets FluidR3-MIT.txt LICENSES.txt

.PHONY: guide release-web validate test-file test-audio help install dev build run test typecheck check test-e2e test-podman
help:
	@printf '%s\n' \
	  'make install      Inštalácia podľa package-lock.json' \
	  'make dev          Vývojový server na porte $(DEV_PORT)' \
	  'make build        Vytvorenie dist/ vrátane Klavir.html' \
	  'make run          Lokálny prehrávač na porte $(PORT)' \
	  'make validate     Kontrola skladieb v hudba/ alebo v MUSIC=adresár' \
	  'make test         Jednotkové testy' \
	  'make test-audio   Kontrola vzoriek v Klavir.html cez FFmpeg' \
	  'make typecheck    Kontrola typov' \
	  'make check        Testy a produkčný build' \
	  'make test-file    Offline súbor v prehliadačoch bez servera' \
	  'make test-e2e     Chromium a Firefox cez lokálny Playwright' \
	  'make test-podman  Testy, build aj prehliadače cez Podman' \
	  'make guide        Obnovenie snímok používateľskej príručky' \
	  'make release-web  ZIP pre web do $(RELEASE_DIR)/ (rozbaliť do koreňa webu)'

install:
	npm ci --no-audit --no-fund
	@touch $(DEPS)

$(DEPS): package.json package-lock.json .npmrc $(wildcard vendor/*.tgz)
	$(MAKE) install

dev: $(DEPS)
	npm run dev -- --host 127.0.0.1 --port $(DEV_PORT) --strictPort

build: $(DEPS)
	npm run build

dist/Klavir.html: $(SOURCES)
	$(MAKE) build

run: dist/Klavir.html
	@echo "http://127.0.0.1:$(PORT)/Klavir.html"
	$(PYTHON) -m http.server $(PORT) --bind 127.0.0.1 --directory dist

release-web: build
	@mkdir -p $(RELEASE_DIR)
	rm -f $(RELEASE_ZIP)
	cd dist && zip -qr -X $(abspath $(RELEASE_ZIP)) $(WEB_FILES)
	@unzip -l $(RELEASE_ZIP)
	@echo "Hotovo: $(RELEASE_ZIP)"

MUSIC ?= $(if $(wildcard hudba/*.piano.json),hudba,klavir/examples)
validate: $(DEPS)
	node tools/validate.mjs "$(MUSIC)"

test: $(DEPS)
	npm test

typecheck: $(DEPS)
	npm run typecheck

check: test build

test-audio: dist/Klavir.html
	$(PYTHON) tests/samples.py

test-file: dist/Klavir.html
	$(PYTHON) tests/offline.py

test-e2e: build
	$(PYTHON) tests/browser.py

test-podman:
	podman build -t $(IMAGE) -f Containerfile .
	mkdir -p screenshots
	podman run --rm --network=none --shm-size=1g --userns=keep-id \
	  -e HOME=/tmp -v "$(CURDIR)/screenshots:/app/screenshots:Z" $(IMAGE)

guide: dist/Klavir.html
	$(PYTHON) tests/guide.py
