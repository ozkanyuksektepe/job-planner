export PATH := $(PATH):/opt/homebrew/bin

.PHONY: install dev dev-api dev-web build run check app install-app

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
	cd frontend && npm test && npm run build
	touch backend/internal/web/dist/.gitkeep

# The Mac app: a window with the server inside (macos/). Needs Xcode's command line tools.
APP := bin/jobPlanner.app
app: build
	rm -rf $(APP) bin/AppIcon.iconset
	mkdir -p $(APP)/Contents/MacOS $(APP)/Contents/Resources
	cp macos/Info.plist $(APP)/Contents/Info.plist
	cp bin/jobplanner $(APP)/Contents/MacOS/jobplanner-server
	swiftc -O -swift-version 5 -o $(APP)/Contents/MacOS/jobPlanner macos/main.swift
	swift macos/icon.swift bin/AppIcon.iconset
	iconutil -c icns -o $(APP)/Contents/Resources/AppIcon.icns bin/AppIcon.iconset
	rm -rf bin/AppIcon.iconset
	codesign --force --sign - $(APP)/Contents/MacOS/jobplanner-server
	codesign --force --sign - $(APP)

# Installs or updates ~/Applications/jobPlanner.app (its data stays in ~/Library/Application Support/jobPlanner)
install-app: app
	./macos/install.sh
