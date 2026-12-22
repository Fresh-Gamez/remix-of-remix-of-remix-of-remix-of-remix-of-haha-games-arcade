import { getRequest } from "@tanstack/react-start/server";

import {
  categoryCollection,
  gameShardKey,
  type CatalogManifest,
  type CatalogPage,
  type GamePageData,
} from "./catalog-shared";
import type { Game } from "./games";
import { canEmbedGame } from "./game-embed";

async function readStaticJson<T>(pathname: string): Promise<T | null> {
  const request = getRequest();
  const url = new URL(pathname, request.url);
  // The local SSR engine normalizes its request origin and drops the dev port.
  // Keep published requests on their original origin.
  if (import.meta.env.DEV && url.hostname === "localhost" && !url.port) {
    url.port = "8080";
  }
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("The game catalog could not be read");
  return (await response.json()) as T;
}

export async function readCatalogPage(collection: string, page: number) {
  return readStaticJson<CatalogPage>(`/data/catalog/browse/${collection}/${page}.json`);
}

export async function readCatalogManifest() {
  const manifest = await readStaticJson<CatalogManifest>("/data/catalog/manifest.json");
  if (!manifest) throw new Error("The game catalog is unavailable");
  return manifest;
}

export async function readGamePage(slug: string): Promise<GamePageData> {
  const [manifest, shard] = await Promise.all([
    readCatalogManifest(),
    readStaticJson<Record<string, Game>>(`/data/games/${gameShardKey(slug)}.json`),
  ]);
  const candidate = shard?.[slug];
  const game = candidate && canEmbedGame(candidate) ? candidate : null;
  if (!game) {
    const page = await readCatalogPage("all", 2);
    return { game: null, related: (page?.items ?? []).slice(0, 6), total: manifest.total };
  }

  const categoryPage = await readCatalogPage(categoryCollection(game.category), 1);
  const feedPage = categoryPage && categoryPage.totalPages > 1
    ? await readCatalogPage(categoryCollection(game.category), 2)
    : null;
  const related = [...(feedPage?.items ?? []), ...(categoryPage?.items ?? [])]
    .filter((item, index, items) => item.slug !== slug && items.findIndex((other) => other.slug === item.slug) === index)
    .slice(0, 6);
  if (related.length < 6) {
    const firstPage = await readCatalogPage("all", 2);
    for (const item of firstPage?.items ?? []) {
      if (item.slug !== slug && !related.some((existing) => existing.slug === item.slug)) {
        related.push(item);
      }
      if (related.length === 6) break;
    }
  }

  return { game, related, total: manifest.total };
}
