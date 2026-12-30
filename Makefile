.PHONY: build-wasm test test-go test-py dev deploy infra-init infra-plan infra-apply

GOROOT := $(shell go env GOROOT)
WASM_EXEC := $(if $(wildcard $(GOROOT)/lib/wasm/wasm_exec.js),$(GOROOT)/lib/wasm/wasm_exec.js,$(GOROOT)/misc/wasm/wasm_exec.js)

build-wasm:
	cd sim && GOOS=js GOARCH=wasm go build -ldflags="-s -w" -o ../public/sim.wasm .
	cp "$(WASM_EXEC)" public/wasm_exec.js

test-go:
	cd sim && go test -v ./...

test-py:
	python3 -m unittest discover -s tests -v

test: test-go test-py

dev: build-wasm
	uv run pywrangler dev

deploy: build-wasm
	uv run pywrangler deploy

infra-init:
	cd infra && terraform init

infra-plan:
	cd infra && terraform plan

infra-apply:
	cd infra && terraform apply
