# ADR-005: Debounced Autosave With Optimistic Concurrency Control

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
Network latency, fast typing, and multiple open tabs can trigger out-of-order saves or silent overwrites.

## Decision
Implement:
1. Client-side 800 ms idle debounce (3000 ms maxWait) with `AbortController` request cancellation for superseded saves.
2. Server-side **Optimistic Concurrency Control** via an integer `version` column on `pages` and `blocks`. Every save verifies `WHERE id = :id AND version = :expectedVersion`, returning `409 CONFLICT` on mismatch.

## Consequences
Prevents stale tabs from silently overwriting newer edits while avoiding pessimistic database row locks during editing.
