# GitHub projects (imported from github.com/FlyingYura)

## career-assistant
Repository: https://github.com/FlyingYura/career-assistant. Main language: Python. Last push: 2026-12-03.

README:
**Career Copilot**
A web app where an AI agent helps **one candidate** pick vacancies, close skill gaps, write cover letters and practise mock interviews — grounded strictly in the candidate's real documents, so it never invents experience.

**Stack:** FastAPI backend + React/Vite frontend, a local LLM served by **LM Studio** (OpenAI-compatible API), the **OpenAI Agents SDK** for the ReAct agent with SQLite memory, and **LangChain + Chroma** for RAG retrieval.

**Features**
- **Vacancy loading** from a URL (LinkedIn, DOU, Djinni, Work.ua) or pasted text — LinkedIn guest API, JSON-LD `JobPosting`, site-specific CSS selectors and a generic fallback parser.
- **Skill gap check** — every extracted requirement is verified against the candidate's documents. Each verdict (Match / Partial / Missing) comes with a literal evidence quote or a model-cited sentence verified in the retrieved context.
- **Cover letters** written only from verified facts, then checked by a grounding pass that rejects unsupported skills and invented "N years of experience" claims.
- **Mock interviews** — questions from a curated bank with reference key points, answers scored 0–10, weak answers automatically feed the learning plan.
- **Learning plans** with real study links (roadmap, docs, tutorials, courses, YouTube videos) built from the skill gap and weak interview answers — links come from a curated catalogue or live search, never hallucinated.
- **GitHub import** — pulls README files of public repositories into the knowledge base as extra evidence.
- **Live ReAct trace** in the chat UI — every tool call (Action) and its result (Observation) is expandable.
- **Deterministic language-level checks** — CEFR ranks (A1–C2, native) are compared in code, not by the model.

**Quick start**
You need **Python 3.10–3.12**, **Node.js 18+**, and **LM Studio** running locally.

**1. LM Studio**
- Load a text model such as `qwen2.5-7b-instruct` (8k+ context recommended) and an embedding model like `nomic-embed-text-v1.5`.
- Developer tab → **Start Server** (default port `1234`).

**2. Backend**
Wait for `Application startup complete` and the `[kb] indexed N chunks` line.

**3. Frontend**
Vite opens http://localhost:5173 and proxies `/api` to the backend on port 8000. For a production build run `npm run build` — FastAPI then serves the UI itself at http://127.0.0.1:8000. To run both at once: `npm run dev:all` inside `frontend/`.


## tasking
Repository: https://github.com/FlyingYura/tasking. Main language: Python. Last push: 2026-09-20.

README:
**ДМТФК+ — автоматизація документообігу заступника директора з академічних питань**
Десктопний застосунок (Python + CustomTkinter + PostgreSQL) для:
- імпорту списків студентів і викладачів із наказів (.doc/.docx);
- розпізнавання наказів про подяки та догани з багаторівневим нарахуванням балів;
- окремого обліку подяк викладачам (без нарахування балів);
- ведення рейтингової системи студентів з історією нарахувань та експортом у Excel.

**Архітектура**
**Схема бази даних**
Рейтинг рахується одним запитом з `JOIN` + `GROUP BY`. Один наказ може
містити кілька секцій (§) з різними рівнями подяки — тоді студент отримує
кілька записів у `achievements` (по одному на секцію), а рейтинг показує
індивідуальний розклад балів, наприклад «№273 (0.5+2+1)».

**Встановлення**
При першому запуску відкрийте **Налаштування** й вкажіть параметри
підключення до PostgreSQL. Пароль зберігається локально у файлі профілю
користувача — для спільного комп'ютера краще не зберігати пароль і
вводити його щоразу.

**Збірка .exe (Windows)**
Готовий файл з'явиться в `dist\`. PostgreSQL усе одно має бути доступний
(локально або в мережі) — параметри підключення задаються в **Налаштування**.

**Відомі обмеження**
- **Зіставлення імен** використовує коефіцієнт подібності рядків
(`difflib`), а не морфологічний аналізатор — прізвища у непрямих
відмінках розпізнаються гірше, ніж у називному.
- **Пароль до БД** зберігається у відкритому файлі профілю користувача.
- **Формат .doc** читається лише на Windows через MS Word (`pywin32`).
На інших ОС файл потрібно попередньо зберегти як `.docx`.
- Парсинг наказів побудований на регулярних виразах під типовий формат
документів коледжу; суттєво інша структура може вимагати коригування.

## reinforcement-learning-dqn
Repository: https://github.com/FlyingYura/reinforcement-learning-dqn. Main language: Jupyter Notebook. Last push: 2026-09-17.

README:
**Reinforcement Learning — DQN on Pendulum-v1**
Deep Q-Network agent that learns to swing up and balance the classic **Pendulum** control task using **Gymnasium** and PyTorch.

**Environment**
**Pendulum-v1**

- Continuous state: angle features + angular velocity (3D observation)
- Continuous torque action in `[-2, 2]`, **discretized** into 11 bins for DQN
- Reward encourages the upright, still position

**What was done**
**Problem setup**
- Inspected observation / action spaces and episode dynamics
- Mapped discrete action indices ↔ torque values via a uniform grid

**DQN components**
- **Q-network**: MLP that maps state → Q-values for each discrete action
- **Experience Replay** buffer for off-policy mini-batch updates
- **ε-greedy** exploration with decay
- Target network / standard DQN training loop (as implemented in the notebook)

**Training & evaluation**
- Baseline hyperparameter configuration and learning curves (episode return over time)
- Validation rollouts of the trained policy
- Saved checkpoint `dqn_pendulum_best.pt` for the best-performing agent

**Outcome**
A working RL stack from environment wrapping to a trained DQN policy on a continuous-control benchmark (via action discretization), with artifacts ready for replay and further tuning.

**Stack**
`Gymnasium` · `PyTorch` · `NumPy` · `matplotlib`

## probabilistic-regression-ensembles
Repository: https://github.com/FlyingYura/probabilistic-regression-ensembles. Main language: Jupyter Notebook. Last push: 2026-09-17.

README:
**Probabilistic Regression & Ensemble Methods**
Delivery-time prediction on the **Food_Time** dataset: classical regressors with uncertainty bands, ensemble models, and a controlled switch from regression to multi-class classification.

**Dataset**
`Food_Time.csv` — tabular features about food delivery orders (numeric + categorical) with a continuous target (delivery time).

**What was done**
**Data preparation**
- Train/test split **80/20**
- Missing-value handling, numeric scaling, categorical encoding via `ColumnTransformer` + `Pipeline`
- Shared preprocessing so every model sees the same feature space

**Probabilistic regression**
- Trained non-ensemble regressors (e.g. Linear / Ridge / ElasticNet / Decision Tree and similar baselines)
- Built **95% prediction bands** as `ŷ ± 1.96 × RMSE_CV`
- Visualized point forecasts vs intervals on the test set
- Tuned **Decision Tree** with `GridSearchCV` and compared metrics before/after (MAE, RMSE, R²)

**Ensembles**
- **Bagging:** Random Forest
- **Boosting:** Gradient Boosting, XGBoost
- **Stacking:** meta-learner over base models
- Compared MAE against base models and drew confidence intervals for the best ensemble

**Regression → classification**
- Discretized the continuous target with **equal-width binning** (`KBinsDiscretizer`), trying different `n_bins` values (e.g. 3 vs 5)
- Trained classifiers on the binned labels and reported accuracy / related metrics
- Analyzed `predict_proba` histograms to spot **overfitting** (mass near 0/1) vs **underfitting** (mass near uniform)
- Tuned **Gradient Boosting** as the classification workhorse

**Metric bridge**
- Approximate mapping between regression MAE and classification accuracy
- Discretized regression predictions and compared them to true bins / class-mean MAE

**Outcome**
Best overall quality came from **regression** (notably ElasticNet / stacking-style ensembles) rather than forcing the problem into classification.

Classification was still useful to study probability calibration and the cost of discretizing a continuous target.

**Stack**
`pandas` · `scikit-learn` · `XGBoost` · `matplotlib` · `seaborn`

## nlp-sentiment-analysis
Repository: https://github.com/FlyingYura/nlp-sentiment-analysis. Main language: Jupyter Notebook. Last push: 2026-09-17.

README:
**NLP — Tweet Sentiment Classification**
Neural text classification for **3-way sentiment** (negative / neutral / positive) on tweets: tokenization, sequence models, and a Self-Attention variant in PyTorch.

**Dataset**
`train.csv` — Sentiment Analysis tweets (~27k rows). Target column `sentiment`; model input is the `text` field. Classes are reasonably balanced (neutral slightly majority).

**What was done**
**Text preprocessing**
- Lowercasing, stripping URLs and @mentions, keeping letters/spaces
- Vocabulary built from training tokens; sequences truncated/padded to a fixed **MAX_LEN**
- Custom `Dataset` + `DataLoader` for batched training

**Architectures compared**
1. **BiLSTM** — bidirectional LSTM with Dropout
2. **1D-CNN** — temporal convolutions over embeddings for local n-gram patterns
3. **BiLSTM + Self-Attention** — attention over LSTM outputs before the classifier

**Training practice**
- Embedding layer → encoder → dense head for 3 classes
- Early stopping on validation quality
- Regularization experiment focused on **Dropout** strength
- Metrics: accuracy, F1, full classification report; optional saved weights `sentiment_model.pt`

**Outcome**
A compact NLP pipeline from raw tweets to neural classifiers, highlighting how recurrence, convolution, and attention each capture different structure in short social-media text.

**Stack**
`PyTorch` · `pandas` · `scikit-learn` · `matplotlib`

## neural-perceptron-classification
Repository: https://github.com/FlyingYura/neural-perceptron-classification. Main language: Jupyter Notebook. Last push: 2026-09-17.

README:
**Neural Perceptron — Binary Classification**
End-to-end **PyTorch** study of single- and multi-layer perceptrons for lung-cancer related binary classification: architecture, optimizers, regularization, and early stopping.

**Dataset**
`variant8-lung-cancer.csv` — tabular medical features (~309 rows, ~15 attributes) with a binary target and a noticeable class imbalance.

**What was done**
**Data pipeline**
- Exploratory look at distributions, missing values, and class balance
- Feature preparation and a custom **Dataset / DataLoader** for mini-batch training

**Model**
- Fully connected network with **BatchNorm**, **Dropout**, **ReLU** hidden activations and **Sigmoid** output for binary prediction
- Training loop with validation monitoring and **Early Stopping**

**Experiments**
- Optimizer comparison: **Adam** vs **SGD** vs **RMSprop** (learning dynamics and final quality)
- Regularization study: **L1** and **L2** weight penalties
- Overfitting diagnostics and the effect of early stopping on generalization
- Final model evaluated with extended classification metrics; weights saved as `lung_cancer_model.pt`

**Outcome**
Practical checklist for training small MLPs on imbalanced tabular data: which optimizer converges reliably, how regularization and dropout curb overfit, and when to stop training.

**Stack**
`PyTorch` · `pandas` · `scikit-learn` · `matplotlib`

## ml-model-training
Repository: https://github.com/FlyingYura/ml-model-training. Main language: Jupyter Notebook. Last push: 2026-09-17.

README:
**ML Model Training — Asthma Classification**
Train, evaluate, and tune classifiers to predict asthma diagnosis from patient features.

**What this project covers**
- Problem framing: binary classification (`diagnosis`)
- Baselines: **Logistic Regression**, **Random Forest**, **Gradient Boosting**
- Metrics focused on medicine: Accuracy, Precision, Recall, **F1**, ROC-AUC
- Stratified train/test split and threshold tuning
- Feature importance analysis
- Hyperparameter search with **RandomizedSearchCV**
- Class imbalance handling (`class_weight` / SMOTE discussion)
- Saving the best model to `models/` and logging metrics to PostgreSQL

**Stack**
`Python` · `pandas` · `scikit-learn` · `imbalanced-learn` (optional) · `joblib` · `SQLAlchemy` · `PostgreSQL`

## ml-model-monitoring
Repository: https://github.com/FlyingYura/ml-model-monitoring. Main language: HTML. Last push: 2026-09-17.

README:
**ML Model Monitoring — Evidently Reports**
Monitor the deployed asthma model in production-like conditions: data drift, target drift, and classification quality over time.

**What this project covers**
- Load **reference** data (historical patients) and **current** predictions from PostgreSQL
- Build **Evidently** reports:
- Data quality
- Data drift
- Target drift
- Classification performance
- Export an HTML dashboard (`lab5_monitoring_dashboard.html`)

**Stack**
`Python` · `pandas` · `SQLAlchemy` · `Evidently` · `PostgreSQL`

## ml-model-deployment
Repository: https://github.com/FlyingYura/ml-model-deployment. Main language: Jupyter Notebook. Last push: 2026-09-17.

README:
**ML Model Deployment — Asthma Prediction API**
Deploy the asthma diagnosis model as a service: **FastAPI** backend + **Next.js** UI for training and inference.

**What this project covers**
- REST API: train model, single/batch predict, health checks
- Model persistence (`lab4/models/model_latest.pkl`)
- PostgreSQL for patients / predictions
- Simple web UI to trigger training and send patient features
- CORS-enabled local full-stack setup

**Stack**
| Layer | Tech |
|--------|------|
| API | FastAPI, Uvicorn, Pydantic |
| ML | scikit-learn, joblib |
| DB | PostgreSQL, SQLAlchemy |
| UI | Next.js 16, React 19, Tailwind CSS |

## fuzzy-logic-name-matching
Repository: https://github.com/FlyingYura/fuzzy-logic-name-matching. Main language: Jupyter Notebook. Last push: 2026-09-17.

README:
**Fuzzy Logic — Similar Name Matching**
An intelligent matching module based on **fuzzy sets**: decide whether two person-name strings refer to the same entity despite typos, nicknames, shortenings, or spelling variants.

**Dataset**
`corner_cases_new.csv` — pairs of names (`Name1`, `Name2`) with challenging “corner case” variations for similarity testing.

**What was done**
**String similarity features**
For each pair, three complementary scores were computed:

- **Jaro–Winkler / token-sort ratio** — character similarity with preference for shared prefixes
- **Soundex** — phonetic match (do the names *sound* alike?)
- **Damerau–Levenshtein** — edit distance turned into a normalized similarity

**Fuzzy system design**
- Defined fuzzy sets and **membership functions** over the continuous similarity scores (e.g. low / medium / high similarity)
- Implemented **fuzzification** of crisp metric values into membership degrees
- Built an **if–then rule base** for fuzzy inference (how combinations of metrics imply “same person” vs “different”)
- Ran inference on the dataset and summarized match decisions / scores

**Analysis**
- Cleaned encoding artifacts and duplicated-fragment cells in the CSV
- Tabulated and visualized membership behavior and final decisions on hard pairs

**Outcome**
A complete mini expert system for name matching: classical string metrics feed a fuzzy controller instead of a single hard threshold, which is more robust on ambiguous real-world name pairs.

**Stack**
`pandas` · `rapidfuzz` · `python-Levenshtein` · `Fuzzy` (Soundex) · `scikit-fuzzy` · `matplotlib`

## dataset-analysis
Repository: https://github.com/FlyingYura/dataset-analysis. Main language: Jupyter Notebook. Last push: 2026-09-17.

README:
**Dataset Analysis — Asthma Disease**
Exploratory data analysis for an asthma diagnosis dataset (Kaggle). Part of an ML pipeline for a clinic-style use case (**BreathWell Clinic**).

**What this project covers**
- Dataset overview: shape, dtypes, descriptive stats, target distribution
- Data quality: missing values, outliers (IQR), duplicates
- Loading data into **PostgreSQL** (`asthma_patients_data`)
- Interactive visuals with **Plotly** (age, BMI, environment, lifestyle vs diagnosis)
- Short conclusions for the business / medical context

**Stack**
`Python` · `pandas` · `numpy` · `matplotlib` · `seaborn` · `plotly` · `SQLAlchemy` · `PostgreSQL`

**How to run**
1. Place `asthma_disease_data.csv` next to the notebook (or update the path in the cells).
2. Configure PostgreSQL connection in the notebook (prefer env vars, do not commit passwords).
3. Open and run `lab1.ipynb` top to bottom.

**Project structure**

## data-preprocessing
Repository: https://github.com/FlyingYura/data-preprocessing. Main language: Jupyter Notebook. Last push: 2026-09-17.

README:
**Data Preprocessing — Asthma Patients**
Feature preparation for the asthma diagnosis ML pipeline. Reads cleaned clinic data from PostgreSQL and produces a model-ready table.

**What this project covers**
- Missing-value analysis and imputation strategy
- Encoding: **Label Encoding** (binary) and **One-Hot** (nominal, `drop_first=True`)
- Outlier handling on numeric features
- Feature scaling with **StandardScaler**
- Writing the processed dataset back to the database

**Stack**
`Python` · `pandas` · `numpy` · `scikit-learn` · `SQLAlchemy` · `PostgreSQL`
