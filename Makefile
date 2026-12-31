.PHONY: build-wasm lower-js bump-assets check-frontend test test-go test-py dev deploy

GOROOT := $(shell go env GOROOT)
WASM_EXEC := $(if $(wildcard $(GOROOT)/lib/wasm/wasm_exec.js),$(GOROOT)/lib/wasm/wasm_exec.js,$(GOROOT)/misc/wasm/wasm_exec.js)

build-wasm:
	cd sim && GOOS=js GOARCH=wasm go build -ldflags="-s -w" -o ../public/sim.wasm .
	cp "$(WASM_EXEC)" public/wasm_exec.js

lower-js:
	python3 scripts/check_frontend.py --lower-js

bump-assets:
	python3 scripts/check_frontend.py --bump-assets

check-frontend:
	python3 scripts/check_frontend.py

test-go:
	cd sim && go test -v ./...

test-py:
	python3 -m unittest discover -s tests -v

test: check-frontend test-go test-py

dev: build-wasm
	uv run pywrangler dev

deploy: check-frontend build-wasm
	uv run pywrangler deploy
