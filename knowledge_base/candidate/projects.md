# Project notes

## Automated Car Service Station Management System
Full-stack platform for managing car-service bookings and repair workflows. Front end in React, back end in FastAPI, data in Firebase/Firestore. Business processes were modeled with IDEF0/IDEF3 and Data Flow Diagrams so that requirements and workflows were documented for stakeholders. API endpoints were tested with Postman and documented with Swagger.

### AI damage detection module
A CNN-based image classifier built with PyTorch/torchvision on EfficientNet-B0. It classifies vehicle damage into 6 categories and returns confidence scores. The model is deployed as a REST endpoint in FastAPI. Evaluation used NumPy, scikit-learn and Matplotlib/Seaborn.

## RAG pipelines: code-first vs low-code
Built the same retrieval-augmented generation workflow twice. Code-first version with LangChain: document loading, chunking, embeddings, vector store retrieval (pgvector and Qdrant) and LLM answer generation. Low-code version in n8n. Compared both approaches in terms of flexibility and development speed.

## Local LLM agent with tools (university lab 6)
Agent built with the OpenAI Agents SDK on top of a local model served by LM Studio through an OpenAI-compatible API (qwen2.5-7b-instruct). The agent has a system instruction, conversation memory in SQLite (SQLiteSession) and four tools: official NBU exchange-rate API with caching and an offline fallback table, a calculator that parses expressions with Python ast instead of eval, a letter counter and a text reverser. The agent plans multi-step tasks by choosing which tools to call and in which order. The project compared answers with and without tools on nine tasks and tested failure scenarios: a tool that always fails, an unknown currency, division by zero, a request with no suitable tool and a max_turns limit.
