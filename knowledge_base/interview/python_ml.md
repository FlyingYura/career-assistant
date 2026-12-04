# Interview Question Bank - Python, ML, Deep Learning, LLM/RAG

## Python

### Q: What is the difference between a list and a tuple in Python?
**Key points:** Lists are mutable, tuples are immutable. Tuples are hashable when their items are hashable, so they can be dictionary keys or set members. Tuples signal fixed-size records and are slightly lighter; lists are for collections that grow or change.

### Q: What is a decorator and how does it work?
**Key points:** A decorator is a function that takes a function and returns a new function, usually a wrapper that adds behaviour before or after the call. The @name syntax is sugar for func = name(func). Use functools.wraps to keep the name and docstring. Typical uses: logging, caching, timing, authorization, retries.

### Q: What are generators and why are they useful?
**Key points:** A generator function uses yield and returns a lazy iterator that produces values one at a time and keeps its local state between yields. It saves memory because the full sequence is never built, which helps with large files or streams. Generator expressions are the compact form.

### Q: What is the GIL and how does it affect concurrency in Python?
**Key points:** In CPython the Global Interpreter Lock lets only one thread execute Python bytecode at a time. CPU-bound code does not speed up with threads. Use multiprocessing, native extensions that release the GIL (NumPy, PyTorch) or other tools for CPU work. Threads and asyncio still work well for I/O-bound tasks.

### Q: What is the difference between is and == and what is the mutable default argument pitfall?
**Key points:** == compares values, is compares object identity. A mutable default such as def f(x, items=[]) is created once at function definition and shared between calls. Use None as the default and create the list inside the function.

### Q: How do context managers and the with statement work?
**Key points:** An object implementing __enter__ and __exit__ (or built with contextlib.contextmanager) sets up and reliably cleans up a resource even if an exception occurs. Examples: files, database connections, locks, temporary directories.

### Q: How does async/await work in Python and when would you use it?
**Key points:** asyncio runs coroutines on a single-threaded event loop. await yields control while waiting for I/O so other tasks can run. It gives concurrency, not parallelism, and suits many network or file operations. Blocking calls inside async code freeze the loop, so run them in a thread or process executor. asyncio.gather runs coroutines concurrently.

### Q: How do you manage dependencies and environments in a Python project?
**Key points:** Use a virtual environment (venv) per project, pin dependencies in requirements.txt or pyproject.toml, keep the lock or version pins in Git, and use Docker for reproducible deployment. Separate dev and runtime dependencies.

## Machine Learning

### Q: What is overfitting and how can you reduce it?
**Key points:** The model fits noise in the training data and performs worse on unseen data. Remedies: more data or augmentation, simpler model, L1/L2 regularization, dropout, early stopping, cross-validation, feature selection. Detect it by comparing training and validation metrics.

### Q: Explain the bias-variance trade-off.
**Key points:** High bias means underfitting (model too simple), high variance means overfitting (model too sensitive to training data). Increasing complexity lowers bias but raises variance. The goal is the complexity that minimizes error on unseen data, found with validation curves or cross-validation.

### Q: What are precision, recall and F1, and when is accuracy misleading?
**Key points:** Precision is TP/(TP+FP), recall is TP/(TP+FN), F1 is their harmonic mean. Accuracy is misleading on imbalanced classes, where predicting the majority class gives high accuracy. Choose the metric by the cost of errors; ROC-AUC or PR-AUC help compare models across thresholds.

### Q: What is data leakage and how do you avoid it?
**Key points:** Leakage is when information from outside the training set (the test set, the future, the target) influences the model, giving unrealistically good results. Split first, then fit scalers and encoders on the training set only, use pipelines, use time-based splits for time series, and watch for features derived from the target.

### Q: How do you handle imbalanced classes?
**Key points:** Use appropriate metrics (precision, recall, PR-AUC), class weights, resampling (over- or undersampling, SMOTE only on the training set), threshold tuning, and collect more minority data. Always keep the validation and test sets in the real distribution.

### Q: What is the difference between L1 and L2 regularization?
**Key points:** L1 (lasso) adds the sum of absolute weights and drives some weights to exactly zero, which gives sparse models and feature selection. L2 (ridge) adds the sum of squared weights and shrinks all weights smoothly. Elastic net combines both.

### Q: Compare random forest and gradient boosting.
**Key points:** Random forest is bagging: many deep trees trained independently on bootstrap samples and averaged, which reduces variance and is hard to overfit. Gradient boosting builds shallow trees sequentially, each correcting the errors of the previous ones, which usually gives higher accuracy but needs more tuning and can overfit.

### Q: When is feature scaling necessary?
**Key points:** Needed for distance-based models (kNN, SVM, k-means), gradient-based models (linear models, neural networks) and regularized models. Not needed for tree-based models. Fit the scaler on the training data only.

## Deep Learning

### Q: Explain backpropagation and gradient descent.
**Key points:** The forward pass computes predictions and loss. Backpropagation applies the chain rule to compute the gradient of the loss with respect to each weight. Gradient descent updates weights in the opposite direction of the gradient, scaled by the learning rate. Variants: mini-batch SGD, momentum, Adam.

### Q: Why are convolutional neural networks good for images?
**Key points:** Convolutions use local receptive fields and shared weights, so they need far fewer parameters than dense layers and detect patterns regardless of position (translation equivariance). Stacked layers learn a hierarchy from edges to textures to objects. Pooling reduces resolution and adds some invariance.

### Q: What is transfer learning and when do you use it?
**Key points:** Reuse a model pretrained on a large dataset (for example EfficientNet on ImageNet), replace the classification head and train it on your data, optionally unfreezing some backbone layers with a small learning rate. It works well when your dataset is small and similar in nature to the pretraining data.

### Q: What are vanishing and exploding gradients and how do you mitigate them?
**Key points:** In deep networks gradients can shrink or grow exponentially through layers, which stops learning or destabilizes it. Mitigation: ReLU-family activations, careful initialization, batch or layer normalization, residual connections, gradient clipping, and suitable optimizers.

### Q: What do batch normalization and dropout do?
**Key points:** Batch normalization normalizes layer activations per mini-batch, stabilizing and speeding up training and allowing higher learning rates. Dropout randomly zeroes activations during training, acting as regularization against overfitting. Both behave differently in training and inference mode.

### Q: How would you evaluate an image classifier before deploying it?
**Key points:** Use a held-out test set that was never used for tuning, look at the confusion matrix and per-class precision and recall, not only accuracy, check confidence calibration and low-confidence cases, test on realistic and noisy inputs, and monitor drift after deployment.

### Q: Explain attention and the Transformer at a high level.
**Key points:** Attention lets each token weigh all other tokens when building its representation, using queries, keys and values. Transformers stack self-attention and feed-forward layers with residual connections and positional information. They process tokens in parallel and scale well, which is the basis of modern LLMs.

## LLMs, RAG and agents

### Q: What is RAG and why use it?
**Key points:** Retrieval-Augmented Generation retrieves relevant passages from an external knowledge base and puts them into the prompt so the model answers from them. It reduces hallucinations, gives access to private or fresh data without retraining, and allows citing sources.

### Q: Describe the steps of a RAG pipeline.
**Key points:** Load documents, split them into chunks, create embeddings, store them in a vector database, embed the user query, retrieve the top-k similar chunks (optionally rerank), build a prompt with the retrieved context, and generate the answer. Index building happens offline; retrieval and generation happen per query.

### Q: How do you choose chunk size and overlap?
**Key points:** Small chunks give precise retrieval but lose context; large chunks keep context but dilute relevance and cost tokens. Typical sizes are a few hundred tokens with 10-20 percent overlap. Prefer structure-aware splitting (by headings or paragraphs) and tune on real questions.

### Q: What are embeddings and how is similarity measured?
**Key points:** Embeddings map text to dense vectors so that semantically similar texts are close. Similarity is usually cosine similarity or dot product. Use the same embedding model for documents and queries, and choose the model by language, domain and context length.

### Q: How do you evaluate a RAG system?
**Key points:** Evaluate retrieval (recall@k, MRR, hit rate on a labelled question set) and generation (faithfulness to the context, answer relevance, correctness). Build a small test set of questions with expected sources, compare variants (chunk size, k, embedding model) and review failures manually.

### Q: How do you reduce hallucinations in an LLM application?
**Key points:** Ground answers in retrieved context, instruct the model to say it does not know when evidence is missing, require citations or quotes, use low temperature, validate outputs in code (for example check that quoted evidence exists), and delegate facts and calculations to tools.

### Q: What is an LLM agent and what is the ReAct pattern?
**Key points:** An agent lets the model decide which tools to call. ReAct alternates reasoning, action (a tool call) and observation (the tool result) until the task is done. Risks: wrong tool choice, endless loops, failing tools; mitigate with clear tool descriptions, a max-turns limit and error handling.

### Q: When would you choose prompting, RAG or fine-tuning?
**Key points:** Prompting first for simple behaviour. RAG when knowledge is large, private or changing. Fine-tuning when you need a consistent style, format or skill that prompting cannot give, and you have good training data. They can be combined.

### Q: Compare pgvector and Qdrant.
**Key points:** pgvector adds vector search to PostgreSQL, so vectors live next to relational data with one system to operate, good for moderate scale. Qdrant is a dedicated vector database with rich payload filtering, quantization and horizontal scaling, better for large collections or heavy vector workloads.

### Q: Compare a low-code tool like n8n with a code-first framework like LangChain for RAG.
**Key points:** Low-code is faster for prototypes, easy to show to non-technical stakeholders and integrates many services, but is less flexible and harder to test and version. Code-first gives full control over chunking, retrieval logic, evaluation and deployment, at the cost of more development time.
