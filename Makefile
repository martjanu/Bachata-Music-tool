.PHONY: setup dev dev-server dev-web test test-server test-web build run notebook

setup:            ## Install Python (CUDA torch) and web dependencies
	cd server && uv sync
	cd web && npm install

dev:              ## Backend with reload on :8000 + Vite on :5173 (open http://localhost:5173)
	$(MAKE) -j2 dev-server dev-web

dev-server:
	cd server && uv run uvicorn bachata.app:create_app --factory --reload --port 8000

dev-web:
	cd web && npm run dev

test: test-server test-web

test-server:
	cd server && uv run pytest

test-web:
	cd web && npm run typecheck && npm test

build:
	cd web && npm run build

run: build        ## Single process serving the built UI on http://127.0.0.1:8000
	cd server && uv run bachata

notebook:         ## Milestone 0 notebook (separation + beat tracking on your songs)
	cd server && uv run jupyter lab ../notebooks
