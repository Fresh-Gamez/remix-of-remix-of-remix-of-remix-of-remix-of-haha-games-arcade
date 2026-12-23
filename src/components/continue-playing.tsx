import { CONTINUE_PLAYING_LIMIT, removeRecentGame, useRecentGames } from "../lib/recent-games";
import { GameCarousel } from "./catalog-showcase";

export function ContinuePlaying() {
  const games = useRecentGames();
  if (!games.length) return null;
  return <GameCarousel title="Continue playing" items={games.slice(0, CONTINUE_PLAYING_LIMIT)}
    historyLink onRemove={removeRecentGame} />;
}