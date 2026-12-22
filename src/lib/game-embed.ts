import type { Game } from "./games";

// No popups or top navigation: third-party games cannot take visitors off the portal.
export const GAME_FRAME_SANDBOX = "allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-orientation-lock";

// Eligible games load immediately when their page opens, without a portal play gate.
export function getGameFrameUrl(game: Pick<Game, "provider" | "embedUrl">): string | null {
  return canEmbedGame(game) ? game.embedUrl : null;
}

export function canEmbedGame(game: Pick<Game, "provider" | "embedUrl">): boolean {
  if (!game.embedUrl) return false;
  try {
    const url = new URL(game.embedUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    if (game.provider === "MacVG") {
      return url.hostname === "macvg-games.github.io" &&
        /^\/(action|strategy|casual|driving)-games\/[^/]+\/$/.test(url.pathname) &&
        !url.search && !url.hash;
    }
    return game.provider === "GameMonetize" &&
      ["html5.gamemonetize.co", "html5.gamemonetize.com"].includes(url.hostname);
  } catch {
    return false;
  }
}
