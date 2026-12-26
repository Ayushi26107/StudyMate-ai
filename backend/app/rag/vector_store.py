import re
from dataclasses import dataclass
from typing import List, Optional, Sequence, Tuple

import numpy as np
from rank_bm25 import BM25Okapi
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


@dataclass
class RetrievedChunk:
    chunk_id: int
    document_id: int
    document_name: str
    page_number: int
    content: str
    score: float


def _tokenize(text: str) -> List[str]:
    return re.findall(r"[a-zA-Z0-9\u0900-\u097F\u0A80-\u0AFF]+", text.lower())


def retrieve_relevant_chunks(
    query: str,
    records: Sequence[Tuple[int, int, str, int, str]],
    top_k: int = 5,
    min_score: float = 0.05,
) -> List[RetrievedChunk]:
    """
    Hybrid semantic + lexical retrieval over document chunks.
    `records`: sequence of (chunk_id, document_id, document_name, page_number, content).
    Combines:
      1. TF-IDF + TruncatedSVD latent semantic cosine similarity (when >= 3 chunks)
      2. TF-IDF cosine similarity
      3. BM25Okapi lexical ranking
    via normalized score fusion.
    """
    if not records or not query.strip():
        return []

    contents = [r[4] for r in records]
    n_docs = len(contents)

    # 1. TF-IDF matrix
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), max_features=8000, stop_words=None)
    try:
        tfidf_matrix = vectorizer.fit_transform(contents + [query])
    except ValueError:
        return []

    doc_vecs = tfidf_matrix[:-1]
    query_vec = tfidf_matrix[-1]
    tfidf_scores = cosine_similarity(query_vec, doc_vecs).flatten()

    # 2. Latent semantic similarity (TruncatedSVD) when corpus is large enough
    if n_docs >= 4 and doc_vecs.shape[1] >= 4:
        n_components = min(64, n_docs - 1, doc_vecs.shape[1] - 1)
        if n_components >= 2:
            svd = TruncatedSVD(n_components=n_components, random_state=42)
            reduced_all = svd.fit_transform(tfidf_matrix)
            svd_scores = cosine_similarity(reduced_all[-1:], reduced_all[:-1]).flatten()
            svd_scores = np.clip(svd_scores, 0.0, 1.0)
        else:
            svd_scores = tfidf_scores
    else:
        svd_scores = tfidf_scores

    # 3. BM25 lexical scores
    tokenized_docs = [_tokenize(c) for c in contents]
    tokenized_query = _tokenize(query)
    if tokenized_query and any(tokenized_docs):
        bm25 = BM25Okapi(tokenized_docs)
        raw_bm25 = np.array(bm25.get_scores(tokenized_query), dtype=float)
        max_bm25 = float(np.max(raw_bm25)) if raw_bm25.size > 0 else 0.0
        bm25_scores = raw_bm25 / max_bm25 if max_bm25 > 0 else np.zeros_like(raw_bm25)
    else:
        bm25_scores = np.zeros(n_docs, dtype=float)

    # Combined hybrid score
    combined = 0.45 * tfidf_scores + 0.25 * svd_scores + 0.30 * bm25_scores
    ranked_indices = np.argsort(combined)[::-1]

    results: List[RetrievedChunk] = []
    for idx in ranked_indices[:top_k]:
        score = float(combined[idx])
        if score < min_score:
            continue
        chunk_id, doc_id, doc_name, page_num, content = records[idx]
        results.append(
            RetrievedChunk(
                chunk_id=chunk_id,
                document_id=doc_id,
                document_name=doc_name,
                page_number=page_num,
                content=content,
                score=round(score, 4),
            )
        )

    return results
