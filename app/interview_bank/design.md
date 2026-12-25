# design interview

## System design

### Q: Design a notification service that sends reminders at a user's local time. How do you handle retries?
**Key points:** Clarify delivery guarantees, time zones, durable scheduling, idempotent delivery, retry limits and monitoring.

### Q: Design a job search service with city, salary and remote filters. How would you keep results fresh?
**Key points:** Define query patterns, normalized records, indexes, pagination, incremental updates and a freshness target.

### Q: Design a file processing service for large résumé uploads. How would you handle bursts?
**Key points:** Separate upload from processing, queue jobs, bound parallelism, expose status and handle failed jobs safely.

### Q: Design a collaborative document editor. What happens if two people edit offline?
**Key points:** Define ordering or conflict policy, version history, reconciliation and user-visible recovery.

## Distributed systems

### Q: Design an appointment service where two users can request the same slot.
**Key points:** Use a database constraint or atomic transaction, retry semantics, clear conflicts and concurrent tests.

### Q: How would you design a cache for popular job searches?
**Key points:** Discuss keys, expiration, invalidation, stampede protection and hit rate versus stale results.

### Q: How would you migrate a growing service to a new database with minimal downtime?
**Key points:** Describe backfill, synchronization, validation, cutover, monitoring and rollback.

### Q: Design an event pipeline for interview analytics. How do late or duplicate events affect metrics?
**Key points:** Discuss event identity, ingestion, deduplication, time windows, replay and consistency.

## Machine learning system design

### Q: Design a model serving service for ranking vacancies. How do you ship a new model safely?
**Key points:** Cover feature consistency, versioning, latency, gradual rollout, quality checks and fallback.

### Q: Design a RAG assistant where users can only retrieve their own documents.
**Key points:** Cover authenticated scope at retrieval, document updates, provenance, isolation tests and evaluation.
