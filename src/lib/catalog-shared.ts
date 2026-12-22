import type { Game } from "./games";

export const CATALOG_PAGE_SIZE = 48;

export type CatalogGameSummary = {
  slug: string;
  title: string;
  category: string;
  thumbnail: string | null;
};

export type CatalogPage = {
  items: CatalogGameSummary[];
  page: number;
  total: number;
  totalPages: number;
};

export type CatalogCategory = {
  name: string;
  slug: string;
  collection: string;
  count: number;
};

export type CatalogCollectionInfo = {
  total: number;
  totalPages: number;
};

export type CatalogManifest = {
  generatedAt: string;
  total: number;
  categories: CatalogCategory[];
  collections: Record<string, CatalogCollectionInfo>;
};

export type GamePageData = {
  game: Game | null;
  related: CatalogGameSummary[];
  total: number;
};

export type SearchIndexEntry = [slug: string, title: string, category: string, thumbnail: string];

export function slugifyCatalogValue(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export function categoryCollection(category: string) {
  return `category/${slugifyCatalogValue(category)}`;
}

export function gameShardKey(slug: string) {
  return `${slug.slice(0, 2)}__`.slice(0, 2);
}

export function toCatalogSummary(game: Game): CatalogGameSummary {
  return {
    slug: game.slug,
    title: game.title,
    category: game.category,
    thumbnail: game.thumbnail,
  };
}
