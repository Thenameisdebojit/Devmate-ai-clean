# Semantic-style chunker - General Domain RAG (Phase 1)
# Target ~800 chars per chunk, ~200 overlap; split at paragraph/sentence boundaries.


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 200) -> list[str]:
    """Split text into overlapping chunks at natural boundaries."""
    if not text or not text.strip():
        return []
    text = text.strip()
    if len(text) <= chunk_size:
        return [text] if text else []

    chunks = []
    separators = ["\n\n", "\n", ". ", " "]
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        slice_ = text[start:end]
        if end < len(text):
            best_sep = -1
            for sep in separators:
                idx = slice_.rfind(sep)
                if idx > chunk_size // 2:
                    best_sep = idx
                    break
            if best_sep > 0:
                slice_ = slice_[: best_sep + len(sep)].rstrip()
                end = start + len(slice_)
        if slice_.strip():
            chunks.append(slice_.strip())
        start = end - overlap
        if start >= len(text):
            break
        if start < 0:
            start = end
    return chunks
