import type { CatalogGameSummary, SearchIndexEntry } from "./catalog-shared";

type SearchRequest = {
  id: number;
  query: string;
};

type SearchResponse = {
  id: number;
  items: CatalogGameSummary[];
  error: string | null;
};

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<SearchRequest>) => void) | null;
  postMessage: (message: SearchResponse) => void;
};

let indexPromise: Promise<SearchIndexEntry[]> | null = null;

function loadIndex() {
  indexPromise ??= fetch("/data/catalog/search-index.json").then((response) => {
    if (!response.ok) throw new Error("Search index unavailable");
    return response.json() as Promise<SearchIndexEntry[]>;
  });
  return indexPromise;
}

function searchIndex(entries: SearchIndexEntry[], query: string) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  const matches: Array<{ item: CatalogGameSummary; score: number }> = [];

  for (const [slug, title, category, thumbnail] of entries) {
    const normalizedTitle = title.toLowerCase();
    const haystack = `${normalizedTitle} ${category.toLowerCase()}`;
    if (!terms.every((term) => haystack.includes(term))) continue;
    const score = normalizedTitle === query.toLowerCase()
      ? 0
      : normalizedTitle.startsWith(terms[0] ?? "")
        ? 1
        : normalizedTitle.includes(terms[0] ?? "")
          ? 2
          : 3;
    matches.push({ item: { slug, title, category, thumbnail: thumbnail || null }, score });
  }

  return matches
    .sort((a, b) => a.score - b.score || a.item.title.localeCompare(b.item.title))
    .slice(0, 60)
    .map((match) => match.item);
}

scope.onmessage = async (event) => {
  const { id, query } = event.data;
  try {
    const entries = await loadIndex();
    scope.postMessage({ id, items: searchIndex(entries, query), error: null });
  } catch {
    indexPromise = null;
    scope.postMessage({ id, items: [], error: "Search is unavailable right now. Please try again." });
  }
};
