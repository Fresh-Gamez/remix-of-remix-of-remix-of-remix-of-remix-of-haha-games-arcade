import { queryOptions } from "@tanstack/react-query";

import { getCatalogManifestFn, getCatalogPageFn, getGamePageFn } from "./catalog.functions";

export function catalogPageQueryOptions(collection: string, page = 1) {
  return queryOptions({
    queryKey: ["catalog", "page", collection, page],
    queryFn: () => getCatalogPageFn({ data: { collection, page } }),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 30_000,
  });
}

export function catalogManifestQueryOptions() {
  return queryOptions({
    queryKey: ["catalog", "manifest"],
    queryFn: () => getCatalogManifestFn(),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function gamePageQueryOptions(slug: string) {
  return queryOptions({
    queryKey: ["catalog", "game", slug],
    queryFn: () => getGamePageFn({ data: { slug } }),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 30_000,
  });
}
