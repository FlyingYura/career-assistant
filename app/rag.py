from __future__ import annotations

import hashlib
import os
import re

os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")

import requests
from langchain_chroma import Chroma
from threading import Lock
from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings
from langchain_text_splitters import MarkdownHeaderTextSplitter, RecursiveCharacterTextSplitter

from . import config, interviews, learning, llm

STOPWORDS = {"the", "a", "an", "of", "and", "or", "in", "to", "with", "for", "is", "on", "at", "by", "as",
             "are", "be", "it", "this", "that", "from", "you", "your", "i", "we", "what", "how", "do", "does"}
KB_FOLDERS = ("candidate", "interview")


class HashingEmbeddings(Embeddings):
    def __init__(self, dim: int = 1024):
        self.dim = dim

    def _vector(self, text: str) -> list[float]:
        words = [w for w in re.findall(r"[a-z0-9+#.]+", text.lower()) if w not in STOPWORDS]
        features = words + [a + "_" + b for a, b in zip(words, words[1:])]
        vec = [0.0] * self.dim
        for feature in features:
            h = int(hashlib.md5(feature.encode("utf-8")).hexdigest(), 16)
            vec[h % self.dim] += 1.0 if (h >> 64) & 1 else -1.0
        norm = sum(v * v for v in vec) ** 0.5
        if norm == 0:
            vec[0], norm = 1.0, 1.0
        return [v / norm for v in vec]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._vector(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._vector(text)


class LMStudioEmbeddings(Embeddings):
    def __init__(self, model: str, batch_size: int = 16):
        self.model, self.batch_size = model, batch_size

    def _embed(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for i in range(0, len(texts), self.batch_size):
            response = requests.post(
                config.LMSTUDIO_URL.rstrip("/") + "/embeddings",
                json={"model": self.model, "input": texts[i:i + self.batch_size], "encoding_format": "float"},
                headers={"Authorization": f"Bearer {config.LMSTUDIO_KEY}"}, timeout=120)
            if response.status_code >= 400:
                raise RuntimeError(f"HTTP {response.status_code}: {response.text[:200]}")
            vectors += [d["embedding"] for d in sorted(response.json()["data"], key=lambda d: d["index"])]
        return vectors

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return self._embed(texts)

    def embed_query(self, text: str) -> list[float]:
        return self._embed([text])[0]


def _read_pdf(path) -> str:
    from pypdf import PdfReader
    return "\n".join((page.extract_text() or "") for page in PdfReader(str(path)).pages)


def load_documents() -> list[Document]:
    docs = [Document(page_content=path.read_text(encoding="utf8"),
                     metadata={"source": path.name, "kb": "interview", "ext": ".md", "shared": True})
            for path in sorted(interviews.BANK.glob("*.md")) if path.stem not in ("github", "vacancy")]
    for topic, guide in learning.STUDY_GUIDES.items():
        docs.append(Document(page_content=f"## {topic}\n{guide['note']}\nPractice: {guide['exercise']}",
                             metadata={"source": "study_guides.md", "kb": "interview", "ext": ".md", "shared": True}))
    for folder in KB_FOLDERS:
        base = config.kb_dir() / folder
        for path in sorted(base.rglob("*")):
            if not path.is_file():
                continue
            ext = path.suffix.lower()
            if ext in (".md", ".txt"):
                text = path.read_text(encoding="utf-8", errors="ignore")
            elif ext == ".pdf":
                text = _read_pdf(path)
            else:
                continue
            if text.strip():
                docs.append(Document(page_content=text, metadata={"source": path.name, "kb": folder, "ext": ext}))
    return docs


def split_documents(docs: list[Document]) -> list[Document]:
    header_splitter = MarkdownHeaderTextSplitter(
        headers_to_split_on=[("#", "h1"), ("##", "h2"), ("###", "h3")], strip_headers=False)
    char_splitter = RecursiveCharacterTextSplitter(chunk_size=config.CHUNK_SIZE, chunk_overlap=config.CHUNK_OVERLAP)
    chunks = []
    for doc in docs:
        if doc.metadata["ext"] == ".md":
            parts = []
            for part in header_splitter.split_text(doc.page_content):
                path = " > ".join(part.metadata[k] for k in ("h1", "h2", "h3") if k in part.metadata)
                body = f"[{path}]\n{part.page_content}" if path else part.page_content
                parts.append(Document(page_content=body, metadata={**doc.metadata, "section": path}))
            pieces = char_splitter.split_documents(parts)
            for piece in pieces:
                section = piece.metadata.get("section", "")
                if section and not piece.page_content.startswith("["):
                    piece.page_content = f"[{section}]\n{piece.page_content}"
        else:
            pieces = char_splitter.split_documents([Document(page_content=doc.page_content,
                                                             metadata={**doc.metadata, "section": ""})])
        chunks.extend(p for p in pieces if p.page_content.strip())
    return chunks


class KnowledgeBase:
    def __init__(self):
        self.init_lock = Lock()
        self.store = None
        self.embedding_mode = "not built"
        self.embedding_note = ""
        self.chunk_count = 0
        self._chunks: list[Document] = []

    def _embeddings(self):
        try:
            model = llm.pick_embedding_model(llm.list_models())
            if model:
                emb = LMStudioEmbeddings(model)
                emb.dimension = len(emb.embed_query("probe"))
                self.embedding_note = ""
                return emb, f"LM Studio: {model}"
            self.embedding_note = "No embedding model found in LM Studio. Load nomic-embed-text-v1.5 for better retrieval."
        except Exception as exc:
            self.embedding_note = f"Embedding call failed, using the offline fallback. Reason: {type(exc).__name__}: {str(exc)[:160]}"
            print(f"[kb] {self.embedding_note}")
        return HashingEmbeddings(), "offline fallback (hashing)"

    def build(self, force: bool = False) -> int:
        chunks = split_documents(load_documents())
        embeddings, mode = self._embeddings()
        def fingerprint(parts):
            contents = "|".join(str(c.metadata) + c.page_content for c in parts)
            settings = mode + str(getattr(embeddings, "dimension", "")) + f"{config.CHUNK_SIZE}/{config.CHUNK_OVERLAP}"
            return hashlib.sha1((contents + settings).encode("utf-8")).hexdigest()[:10]

        signature = fingerprint(chunks)

        def open_store():
            return Chroma(collection_name=f"kb_{signature}", embedding_function=embeddings,
                          persist_directory=str(config.chroma_dir()),
                          collection_metadata={"hnsw:space": "cosine"})

        store = open_store()
        exists = bool(store.get(limit=1)["ids"])
        if exists and force:
            store.delete_collection()
            store, exists = open_store(), False
        if not exists and chunks:
            store.add_documents(chunks)
        # New shared materials must not invalidate personal plans or tailored documents.
        self.version = fingerprint(c for c in chunks if not c.metadata.get("shared"))
        self.store, self.embedding_mode, self.chunk_count, self._chunks = store, mode, len(chunks), chunks
        return len(chunks)

    def search(self, query: str, kb: str | None = None, k: int | None = None) -> list[dict]:
        if self.store is None:
            self.build()
        flt = {"kb": kb} if kb in KB_FOLDERS else None
        pairs = self.store.similarity_search_with_score(query, k=k or config.TOP_K, filter=flt)
        return [{"text": doc.page_content, "source": doc.metadata.get("source", ""),
                 "kb": doc.metadata.get("kb", ""), "section": doc.metadata.get("section", ""),
                 "score": round(max(0.0, 1.0 - float(dist)), 3)} for doc, dist in pairs]

    def all_chunks(self, kb: str) -> list[dict]:
        if self.store is None:
            self.build()
        return [{"text": c.page_content, "source": c.metadata.get("source", ""), "kb": c.metadata.get("kb", ""),
                 "section": c.metadata.get("section", "")} for c in self._chunks if c.metadata.get("kb") == kb]

    def files(self) -> dict:
        out = {}
        for folder in KB_FOLDERS:
            base = config.kb_dir() / folder
            out[folder] = [{"name": p.name, "size": p.stat().st_size} for p in sorted(base.glob("*")) if p.is_file()]
        return out


KB = KnowledgeBase()
_accounts = {}


def current() -> KnowledgeBase:
    key = config.account.get()
    if key is None:
        return KB
    return _accounts.setdefault(key, KnowledgeBase())


def search(query: str, kb: str | None = None, k: int | None = None) -> list[dict]:
    return current().search(query, kb=kb, k=k)
