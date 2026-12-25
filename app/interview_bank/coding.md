# coding interview

## Arrays and strings

### Q: Write a function that returns the first non-repeating character in a string, or null. Include tests and complexity.
**Key points:** Count occurrences then traverse in input order. Explain empty input and repeated characters. Linear time and space proportional to distinct characters.

### Q: Given an array of integers and a target, return two different indices whose values sum to it, or null. Show tests.
**Key points:** Store seen indices by value and check for the complement before insertion. Handle duplicates and no match. Expected linear time.

### Q: Merge overlapping closed intervals in arbitrary order. Show code and a test for touching endpoints.
**Key points:** Sort by start, merge when start is at most the last end and keep the maximum end. Handle empty and nested intervals. O(n log n) time.

### Q: Write a function to find the longest substring without repeated characters. Explain its runtime.
**Key points:** Use a sliding window and last seen positions, never move the start backward. Test empty input and repeated characters. Linear time.

## Data structures

### Q: Implement a queue using two stacks. What is the amortized cost per operation?
**Key points:** Enqueue on one stack, transfer only when the output stack is empty. Handle underflow and explain amortized constant time.

### Q: Implement a balanced bracket checker for (), [] and {}. Show two failing test cases.
**Key points:** Push opening symbols, match closing symbols against the top, reject unmatched closings and leftover openings. Linear time.

### Q: Given a graph of dependencies, write code to return a valid build order or report a cycle.
**Key points:** Topological sort with indegrees or DFS states. Include isolated nodes, cycles and disconnected components. O(V + E).

### Q: Write a function that finds the shortest path length through a grid with blocked cells using four directions.
**Key points:** Use breadth-first search, mark visited when enqueuing, check boundaries and blocked endpoints. Test unreachable and single-cell grids.

## Python

### Q: Write a Python generator that yields batches of size k from an iterable, including the final partial batch.
**Key points:** Validate k, avoid materializing the input, yield independent batches and test empty and uneven cases.

### Q: Write Python code to count unique applicants by city from a stream of city and applicant ID pairs.
**Key points:** Use a mapping of sets, handle duplicate IDs, define a policy for missing cities and explain memory usage.

## SQL

### Q: Write SQL to return each user and their latest application from users(id) and applications(id, user_id, created_at). Include users without applications.
**Key points:** Rank by created_at and id per user, left join the top row with the rank condition in ON. Explain ties and an index.

### Q: Write SQL to find duplicate emails in users(id, email), ignoring case and NULLs.
**Key points:** Filter out NULL, group by lower(email), and use HAVING COUNT(*) > 1. Explain normalization and a test case.
