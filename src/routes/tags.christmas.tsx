import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { z } from "zod";
import { GamePortal } from "../components/game-portal";
import { catalogManifestQueryOptions, catalogPageQueryOptions } from "../lib/catalog";

export const Route = createFileRoute("/tags/christmas")({
  validateSearch: z.object({ q: z.string().optional() }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(catalogManifestQueryOptions()),
      context.queryClient.ensureQueryData(catalogPageQueryOptions("christmas", 1)),
    ]);
  },
  head: () => ({ meta: [
    { title: "Christmas games | Fresh Games" },
    { name: "description", content: "Explore festive puzzles, holiday adventures, and Christmas games from the catalog." },
    { property: "og:title", content: "Christmas games | Fresh Games" },
    { property: "og:description", content: "Explore festive puzzles, holiday adventures, and Christmas games from the catalog." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: CatalogPage,
  errorComponent: CatalogError,
  notFoundComponent: () => <main className="game-player-missing"><h1>Collection not found</h1><Link to="/">Browse all games</Link></main>,
});

function CatalogPage() {
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  return <GamePortal collection="christmas" title="Christmas games" description="Explore festive puzzles, holiday adventures, and Christmas games from the catalog."
    searchQuery={q ?? ""}
    onSearchChange={(query) => void navigate({ to: ".", replace: true, resetScroll: false, search: query ? { q: query } : {} })} />;
}

function CatalogError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return <main className="game-player-missing"><h1>The games didn’t load</h1>
    <p>Please try loading the catalog again.</p>
    <button type="button" onClick={() => { void router.invalidate(); reset(); }}>Try again</button>
    <Link to="/">Browse all games</Link></main>;
}
