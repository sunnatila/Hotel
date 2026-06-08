# HotelOS — developer task runner
#
# Usage: make <target>
# Run `make help` to list all available targets.

COMPOSE      := docker compose
COMPOSE_DEV  := docker compose -f docker-compose.yml -f docker-compose.dev.yml

.DEFAULT_GOAL := help
.PHONY: help up down logs migrate seed test test-e2e lint dev build

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

up: ## Start the full stack (production-like)
	$(COMPOSE) up -d --build

dev: ## Start the stack in development mode with hot reload
	$(COMPOSE_DEV) up --build

down: ## Stop and remove all containers
	$(COMPOSE) down

logs: ## Tail logs from all services
	$(COMPOSE) logs -f --tail=100

migrate: ## Run database migrations
	$(COMPOSE) exec backend alembic upgrade head

seed: ## Wipe and reload demo data (rooms, guests, menu, orders, technicians, cleaners, requests)
	$(COMPOSE) --profile tools run --rm seed --reset

test: ## Run the per-service pytest suites
	$(COMPOSE) exec reception pytest

test-e2e: ## Run the end-to-end scenario suite (writes tests/report.html)
	@mkdir -p tests
	docker build -t hotelos-e2e ./backend/e2e
	-docker rm -f hotelos-e2e-run >/dev/null 2>&1
	docker run --name hotelos-e2e-run --network hotelos-net \
		-e API_BASE=http://nginx/api hotelos-e2e
	docker cp hotelos-e2e-run:/reports/report.html tests/report.html
	docker rm -f hotelos-e2e-run >/dev/null 2>&1
	@echo "Report: tests/report.html"

lint: ## Run linters across the codebase
	$(COMPOSE) exec backend ruff check .
	$(COMPOSE) exec frontend npm run lint

build: ## Build all images without starting containers
	$(COMPOSE) build
