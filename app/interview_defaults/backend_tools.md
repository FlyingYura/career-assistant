# Interview Question Bank - Backend, Databases, DevOps, Frontend

## REST APIs and FastAPI

### Q: What is a REST API and which HTTP methods and status codes do you use?
**Key points:** REST exposes resources through URLs and uses HTTP methods: GET reads, POST creates, PUT replaces, PATCH partially updates, DELETE removes. GET, PUT and DELETE are idempotent. Common codes: 200 OK, 201 Created, 400 bad request, 401 unauthorized, 403 forbidden, 404 not found, 422 validation error, 500 server error.

### Q: Why use FastAPI?
**Key points:** Type hints plus Pydantic give automatic request validation and serialization, OpenAPI and Swagger documentation is generated automatically, it supports async endpoints, dependency injection, and has high performance on top of Starlette.

### Q: How do you serve an ML model through an API?
**Key points:** Load the model once at startup, not per request. Validate input, apply exactly the same preprocessing as in training, return predictions with confidence scores, add a health endpoint, version the model and API, log requests and latency, containerize with Docker, and consider batching and timeouts.

### Q: What is the difference between def and async def endpoints in FastAPI?
**Key points:** async def runs on the event loop, so blocking or CPU-heavy calls inside it freeze other requests. Plain def endpoints run in a thread pool. Use async def with awaitable I/O libraries; use def or a worker queue for blocking or heavy model inference.

### Q: How would you secure an API?
**Key points:** Use HTTPS, authenticate with API keys, OAuth2 or JWT, authorize per resource, validate all input, rate-limit, keep secrets in environment variables and never in Git, and configure CORS deliberately.

## Databases

### Q: Explain the main SQL JOIN types.
**Key points:** INNER JOIN returns rows matching in both tables. LEFT JOIN returns all rows from the left table plus matches from the right (NULL when none). RIGHT JOIN is the mirror. FULL OUTER JOIN returns all rows from both. CROSS JOIN returns the Cartesian product.

### Q: What is an index and what are its trade-offs?
**Key points:** An index (often a B-tree) speeds up lookups, joins and sorting on the indexed columns. It costs disk space and slows writes because it must be updated. Index columns used in filters and joins; check queries with EXPLAIN.

### Q: What is normalization and when would you denormalize?
**Key points:** Normalization splits data into related tables to remove redundancy and update anomalies. Denormalization duplicates data to make reads faster or simpler, accepted for read-heavy or analytical workloads and many NoSQL stores.

### Q: What are ACID transactions?
**Key points:** Atomicity (all or nothing), Consistency (valid state to valid state), Isolation (concurrent transactions do not interfere), Durability (committed data survives crashes). Relational databases such as PostgreSQL provide them; document stores like Firestore offer more limited transactions.

### Q: When would you choose a relational database over a NoSQL one?
**Key points:** Choose relational for structured data with relationships, joins and strong consistency needs. Choose NoSQL for flexible schemas, huge scale, simple access patterns or real-time sync. The choice follows the access patterns of the application.

## Git and Docker

### Q: What is the difference between git merge and git rebase?
**Key points:** Merge combines branches and keeps history with a merge commit. Rebase replays your commits on top of another branch for a linear history but rewrites commits, so do not rebase shared branches. Typical flow: feature branches, pull requests, code review.

### Q: What is Docker and what is the difference between an image and a container?
**Key points:** Docker packages an app with its dependencies so it runs the same everywhere. An image is the read-only template built from a Dockerfile; a container is a running instance of an image. Order Dockerfile layers so dependencies are cached, and use docker-compose for multi-service setups.

## Frontend (React / JavaScript)

### Q: What is the difference between props and state in React?
**Key points:** Props are read-only inputs passed from a parent component. State is data owned by a component that changes over time and triggers re-rendering. Use hooks such as useState for state and useEffect for side effects.

### Q: How do you fetch data from an API in React and handle loading and errors?
**Key points:** Call the API in useEffect (or a data library), keep loading, error and data in state, show a spinner and an error message, cancel or ignore outdated requests, and configure CORS on the server.

### Q: What are promises and async/await in JavaScript?
**Key points:** A promise represents a future result in pending, fulfilled or rejected state. async/await is syntax over promises that makes asynchronous code read sequentially; errors are handled with try/catch. The event loop runs callbacks without blocking the main thread.
