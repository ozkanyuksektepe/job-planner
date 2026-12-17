export PATH := $(PATH):/opt/homebrew/bin

.PHONY: install dev dev-api dev-web build run check

install:
	cd frontend && npm install

# Go API on :8080 + Vite on :5173 (open http://localhost:5173)
dev:
	@trap 'kill 0' INT TERM; \
	(cd backend && go run ./cmd/jobplanner -db ../jobplanner.db) & \
	(cd frontend && npm run dev) & \
	wait

dev-api:
	cd backend && go run ./cmd/jobplanner -db ../jobplanner.db

dev-web:
	cd frontend && npm run dev

build:
	cd frontend && npm run build
	touch backend/internal/web/dist/.gitkeep
	cd backend && go build -o ../bin/jobplanner ./cmd/jobplanner

run: build
	./bin/jobplanner -db jobplanner.db

check:
	cd backend && go vet ./... && go test ./... && go build ./...
	cd frontend && npm run build
	touch backend/internal/web/dist/.gitkeep
