# ADR-001: Modular Monolith Over Microservices

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
WorkSpace comprises interconnected domains (Auth, Workspaces, Pages, Blocks, Databases, Search, Collaboration, Attachments). We must choose between microservices and a modular monolith.

## Problem
Microservices introduce distributed transactions, service discovery, cross-network latency, duplicated schema/validation code, and complex CI/CD orchestration early in development.

## Options Considered
1. **Microservices** (separate services for Auth, Pages, Search, Realtime).
2. **Modular Monolith** (single Express + TypeScript runtime with strictly encapsulated `src/modules/<domain>` folders).

## Decision
Adopt a **Modular Monolith** for Phases 0–12, with clean service interfaces enabling future extraction if a specific module (e.g., AI workers or CRDT WebSocket gateways) hits independent scaling limits.

## Advantages
- Single ACID PostgreSQL database transaction across workspace creation + member assignment + activity logging.
- Zero inter-service serialization overhead.
- Fast local debugging and unified integration tests.

## Disadvantages
- Single deployable artifact means memory-heavy tasks (e.g., future AI batch jobs) must be offloaded carefully or isolated later.

## Consequences
Modules must never bypass another module's service layer by querying its internal tables directly unless executing a documented read join or transaction.
