import importlib.util
import math
import re
import sys
import types


def _missing(name):
    try:
        return importlib.util.find_spec(name) is None
    except (ImportError, ValueError):
        return True


def _mod(name, **attrs):
    m = types.ModuleType(name)
    m.__dict__.update(attrs)
    sys.modules[name] = m
    return m


class Document:
    def __init__(self, page_content, metadata=None):
        self.page_content, self.metadata = page_content, dict(metadata or {})


class Embeddings:
    pass


class MarkdownHeaderTextSplitter:
    def __init__(self, headers_to_split_on, strip_headers=True):
        self.keys = {h: k for h, k in headers_to_split_on}

    def split_text(self, text):
        out, stack, cur = [], {}, None
        for line in text.splitlines():
            m = re.match(r"^(#{1,3})\s+(.*)$", line)
            if m:
                if cur:
                    out.append(cur)
                level = len(m.group(1))
                stack = {k: v for k, v in stack.items() if int(k[1]) < level}
                stack[f"h{level}"] = m.group(2).strip()
                cur = Document(line + "\n", dict(stack))
            elif cur:
                cur.page_content += line + "\n"
        if cur:
            out.append(cur)
        return out


class RecursiveCharacterTextSplitter:
    def __init__(self, chunk_size, chunk_overlap):
        self.size = chunk_size

    def split_documents(self, docs):
        out = []
        for d in docs:
            t = d.page_content
            for i in range(0, len(t), self.size):
                out.append(Document(t[i:i + self.size], d.metadata))
        return out


class OpenAIEmbeddings:
    def __init__(self, **kw):
        pass

    def embed_query(self, text):
        raise ConnectionError("LM Studio not running (stub)")


class Chroma:
    collections = {}

    def __init__(self, collection_name, embedding_function, persist_directory=None, collection_metadata=None):
        self.name, self.emb = collection_name, embedding_function
        self.docs = Chroma.collections.setdefault(collection_name, [])

    def get(self, limit=None):
        return {"ids": [str(i) for i in range(len(self.docs))][:limit]}

    def add_documents(self, docs):
        for d in docs:
            self.docs.append((d, self.emb.embed_query(d.page_content)))

    def delete_collection(self):
        Chroma.collections.pop(self.name, None)

    def similarity_search_with_score(self, query, k=4, filter=None):
        q = self.emb.embed_query(query)
        scored = []
        for d, v in self.docs:
            if filter and any(d.metadata.get(a) != b for a, b in filter.items()):
                continue
            scored.append((d, 1 - sum(x * y for x, y in zip(q, v))))
        return sorted(scored, key=lambda p: p[1])[:k]


class RunContextWrapper:
    def __init__(self, context=None):
        self.context = context

    def __class_getitem__(cls, item):
        return cls


def install():
    if _missing("langchain_core"):
        _mod("langchain_core")
        _mod("langchain_core.documents", Document=Document)
        _mod("langchain_core.embeddings", Embeddings=Embeddings)
        _mod("langchain_text_splitters", MarkdownHeaderTextSplitter=MarkdownHeaderTextSplitter,
             RecursiveCharacterTextSplitter=RecursiveCharacterTextSplitter)
        _mod("langchain_openai", OpenAIEmbeddings=OpenAIEmbeddings)
        _mod("langchain_chroma", Chroma=Chroma)
    if _missing("agents"):
        _mod("agents", RunContextWrapper=RunContextWrapper, function_tool=lambda f: f)
