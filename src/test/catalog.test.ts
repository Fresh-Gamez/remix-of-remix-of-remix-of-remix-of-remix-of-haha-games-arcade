import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => new Request("https://arcade.example/game/test"),
}));

import { readGamePage } from "../lib/catalog.server";
import { gameShardKey } from "../lib/catalog-shared";

afterEach(() => vi.unstubAllGlobals());

function useCatalogFiles() {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: URL) => {
    calls.push(input.pathname);
    try {
      return new Response(readFileSync(`public${input.pathname}`, "utf8"), { status: 200 });
    } catch {
      return new Response("", { status: 404 });
    }
  }));
  return calls;
}

describe("sharded player catalog", () => {
  it("loads an exact feed game beyond the original 43 without loading the full catalog", async () => {
    const calls = useCatalogFiles();
    const result = await readGamePage("bolt-pop-screw-puzzle");
    expect(result.game?.title).toBe("Bolt Pop! Screw Puzzle");
    expect(result.game?.embedUrl).toBe("https://html5.gamemonetize.co/kewz7xpg8t1madcp5kpei1xbxygtuu5j/");
    expect(result.total).toBe(39596);
    expect(calls.filter((path) => path.startsWith("/data/games/"))).toEqual(["/data/games/bo.json"]);
    expect(calls).not.toContain("/data/catalog/search-index.json");
    expect(result.related).toHaveLength(6);
    expect(result.related.some((item) => item.slug === result.game?.slug)).toBe(false);
  });

  it("does not substitute a different game for an unknown exact title", async () => {
    useCatalogFiles();
    const result = await readGamePage("e-life-simulator");
    expect(result.game).toBeNull();
    expect(result.related).toHaveLength(6);
  });

  it("loads an exact MacVG game from a single detail shard", async () => {
    const calls = useCatalogFiles();
    const index = JSON.parse(readFileSync("public/data/catalog/search-index.json", "utf8")) as string[][];
    const match = index.find((item) => item[1] === "Retro Bowl" && item[0]?.includes("macvg"));
    const slug = match?.[0] ?? "retro-bowl";
    const result = await readGamePage(slug);
    expect(result.game?.provider).toBe("MacVG");
    expect(result.game?.embedUrl).toBe("https://macvg-games.github.io/driving-games/retro-bowl/");
    expect(calls.filter((path) => path.startsWith("/data/games/"))).toHaveLength(1);
    expect(calls).not.toContain("/data/catalog/search-index.json");
  });

  it("keeps browse pages limited to 48 summaries", () => {
    const page = JSON.parse(readFileSync("public/data/catalog/browse/all/1.json", "utf8"));
    expect(page.items).toHaveLength(48);
    expect(page.items.every((item: Record<string, unknown>) => !("embedUrl" in item) && !("description" in item))).toBe(true);
    expect(gameShardKey("bolt-pop-screw-puzzle")).toBe("bo");
  });
});