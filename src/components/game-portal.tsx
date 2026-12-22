import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Search, ChevronDown } from "lucide-react";
import { catalogManifestQueryOptions, catalogPageQueryOptions } from "../lib/catalog";
import type { CatalogGameSummary } from "../lib/catalog-shared";
import { VirtualGameGrid } from "./virtual-game-grid";
import { GameCard } from "./game-card";
import { CatalogGuide, CategoryCarousel, GameCarousel } from "./catalog-showcase";

type GamePortalProps = { collection: string; title: string; description: string; searchQuery: string; onSearchChange: (query: string) => void };
type WorkerResponse = { id: number; items: CatalogGameSummary[]; error: string | null };

export function GamePortal({ collection, title, description, searchQuery, onSearchChange }: GamePortalProps) {
  const queryClient = useQueryClient();
  const { data: initialPage } = useSuspenseQuery(catalogPageQueryOptions(collection, 1));
  const { data: manifest } = useSuspenseQuery(catalogManifestQueryOptions());
  const [items, setItems] = useState(initialPage?.items ?? []);
  const [nextPage, setNextPage] = useState(2);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [searchItems, setSearchItems] = useState<CatalogGameSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [browseOpen, setBrowseOpen] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const loadingRef = useRef(false);

  useEffect(() => {
    const worker = new Worker(new URL("../lib/catalog-search.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (event.data.id !== requestRef.current) return;
      setSearchItems(event.data.items);
      setSearchError(event.data.error ?? "");
      setSearching(false);
    };
    worker.onerror = () => {
      setSearchError("Search is unavailable right now. Please try again.");
      setSearching(false);
    };
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  const normalizedQuery = searchQuery.trim();
  useEffect(() => {
    if (!normalizedQuery) {
      requestRef.current += 1;
      setSearchItems([]);
      setSearchError("");
      setSearching(false);
      return;
    }
    setSearching(true);
    const id = ++requestRef.current;
    const timeout = window.setTimeout(() => {
      workerRef.current?.postMessage({ id, query: normalizedQuery });
    }, 140);
    return () => window.clearTimeout(timeout);
  }, [normalizedQuery]);

  const loadMore = useCallback(() => {
    if (loadingRef.current || !initialPage || nextPage > initialPage.totalPages || normalizedQuery) return;
    loadingRef.current = true;
    setLoadingMore(true);
    setLoadError("");
    void queryClient
      .fetchQuery(catalogPageQueryOptions(collection, nextPage))
      .then((page) => {
        if (!page) throw new Error("Page unavailable");
        setItems((current) => {
          const existing = new Set(current.map((item) => item.slug));
          return [...current, ...page.items.filter((item) => !existing.has(item.slug))];
        });
        setNextPage(page.page + 1);
      })
      .catch(() => setLoadError("More games could not be loaded. Please try again."))
      .finally(() => {
        loadingRef.current = false;
        setLoadingMore(false);
      });
  }, [collection, initialPage, nextPage, normalizedQuery, queryClient]);

  const displayedItems = normalizedQuery ? searchItems : items;
  const hasMore = !normalizedQuery && Boolean(initialPage && nextPage <= initialPage.totalPages);
  if (!initialPage) throw new Error("This catalog collection is unavailable");
  const homepage = collection === "all" && !normalizedQuery;
  const categoryOrder = ["io", "action", "adventure", "arcade", "girls", "hypercasual", "clicker", "racing", "puzzle", "shooting", "sports", "2-player"];

  return <main className="portal-main" id="main-content" tabIndex={-1}>
    {homepage ? <>
      <h1 className="portal-visually-hidden">Free online games</h1>
      <section className="fresh-featured" aria-label="Featured now">
        <div className="fresh-section-heading"><h2>Featured now 🔥</h2><a className="fresh-see-all" href="#discover-games">Explore games <ChevronDown size={14} /></a></div>
        <div className="fresh-mosaic">{initialPage.items.slice(0, 9).map((game, index) => <GameCard key={game.slug} game={game} index={index} />)}</div>
      </section>
      <GameCarousel title="New & featured games" items={initialPage.items.slice(9, 27)} />
      <GameCarousel title="Explore favorites 🏆" items={initialPage.items.slice(24, 48)} multirow />
      {categoryOrder.map(slug => { const category = manifest.categories.find(item => item.slug === slug); return category ? <CategoryCarousel key={slug} category={category} /> : null; })}
      <section className="fresh-discovery" id="discover-games"><div className="fresh-section-heading"><h2>Discover more games</h2></div><p>Find your next favorite in the full catalog.</p><button type="button" className="fresh-browse-button" aria-expanded={browseOpen} aria-controls="full-catalog-grid" onClick={() => setBrowseOpen(open => !open)}>{browseOpen ? "Hide full catalog" : `Explore all ${manifest.total.toLocaleString("en-US")} games`} <ChevronDown size={18} /></button></section>
    </> : <section className="portal-intro"><h1>{normalizedQuery ? `Search results for “${normalizedQuery}”` : title}</h1><p>{normalizedQuery ? "Matching games from the complete catalog." : description}</p><span>{normalizedQuery ? `${displayedItems.length} shown (up to 60 matches)` : `${initialPage.total.toLocaleString("en-US")} games`}</span></section>}
    <div className="portal-results-status" role="status" aria-live="polite">{searching ? "Searching the full catalog…" : searchError || loadError}</div>
    {(!homepage || browseOpen) && <div id="full-catalog-grid"><VirtualGameGrid items={displayedItems} hasMore={hasMore} loadingMore={loadingMore} onLoadMore={loadMore} /></div>}
    {!searching && normalizedQuery && displayedItems.length === 0 && !searchError && <div className="portal-empty"><Search size={42} /><h2>No games found</h2><p>Try a shorter title or browse a category from the menu.</p><button type="button" onClick={() => onSearchChange("")}>Show all games</button></div>}
    {loadError && <button type="button" className="portal-retry" onClick={loadMore}>Try loading more</button>}
    {loadingMore && <p className="portal-loading">Loading more games…</p>}
    <CatalogGuide categories={manifest.categories} />
  </main>;
}
