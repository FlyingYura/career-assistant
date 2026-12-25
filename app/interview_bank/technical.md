# technical interview

## SQL and PostgreSQL

### Q: A SQL query became slower after a table grew. What would you inspect first?
**Key points:** Compare plans and actual row counts, inspect statistics, selectivity and indexes, then benchmark a representative workload.

### Q: How can a SQL transaction prevent two workers from claiming the same task?
**Key points:** Explain row locking or a conditional update, transaction boundaries, retries and a concurrency test.

## Python

### Q: How does a Python generator differ from a list comprehension for a large input?
**Key points:** Compare lazy evaluation, memory, one-shot iteration and when the work occurs.

### Q: When would you use a Python context manager for a database connection?
**Key points:** Explain resource ownership, cleanup on exceptions and how transaction rollback differs from closing.

## Machine Learning

### Q: Why might a classifier with 99 percent accuracy be unusable?
**Key points:** Check class imbalance, baseline, costs, recall and precision at an appropriate threshold.

### Q: How would you spot data leakage in a time series model?
**Key points:** Check time ordering, feature availability and preprocessing fitted on training data only. Use a forward validation split.

## RAG and LLMs

### Q: How would you distinguish RAG retrieval failures from generation failures?
**Key points:** Create labeled queries, measure retrieval recall, compare answers with gold context and check grounding.

### Q: How would you evaluate a change in chunk size for a RAG application?
**Key points:** Hold corpus and evaluation queries fixed, compare retrieval, grounded answers, latency and cost.

## React and TypeScript

### Q: How can a React search field show outdated results even if requests succeed?
**Key points:** Explain out-of-order responses, cancellation or latest request guards, and testing with delayed responses.

### Q: How does TypeScript narrowing help with loading, error and success states?
**Key points:** Describe a discriminated union, safe access after checking the discriminant and exhaustive handling.

## Docker

### Q: A Docker service starts before its database is ready. How would you diagnose and address it?
**Key points:** Check logs and connectivity, readiness checks, bounded retries and restart behavior.

## Testing

### Q: How would you test a service that depends on an unreliable external API?
**Key points:** Separate unit and contract tests, simulate timeouts and malformed responses, and verify retries and error handling.

## Java

### Q: What can go wrong when a mutable object is used as a Java HashMap key?
**Key points:** Explain stable equality and hash codes, failed lookups after mutation and immutable keys.

## JavaScript

### Q: How do promises and timers interact with the JavaScript event loop?
**Key points:** Describe synchronous work, microtasks before the next timer task, and how long synchronous work blocks updates.
