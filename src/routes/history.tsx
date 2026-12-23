import { createFileRoute, Link } from "@tanstack/react-router";
import "../styles/pages/player.css";
import { removeRecentGame, useRecentGames } from "../lib/recent-games";
import { RecentGameCard } from "../components/recent-game-card";
import { ClearHistoryButton } from "../components/clear-history-button";

export const Route = createFileRoute("/history")({
  head: () => ({ meta: [
    { title: "Game history | Fresh Games" },
    { name: "description", content: "Return to your recently played games on Fresh Games. Browse and manage your game history." },
    { property: "og:title", content: "Game history | Fresh Games" },
    { property: "og:description", content: "Return to your recently played games on Fresh Games. Browse and manage your game history." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: HistoryPage,
});

function HistoryPage() {
  const games = useRecentGames();
  return <main className="fresh-history" id="main-content">
    <div className="fresh-section-heading"><h1>History</h1>
      {games.length > 0 && <ClearHistoryButton />}
    </div>
    <p>Games you opened during this visit, newest first. Reloading or closing the page resets this list.</p>
    {games.length ? <div className="fresh-history-grid" aria-label="Recently played games">
      {games.map((game, index) => <RecentGameCard key={game.slug} game={game} index={index} onRemove={removeRecentGame} />)}
    </div> : <div className="fresh-history-empty"><h2>No games played yet</h2>
      <p>Open a game and let its player load to find it here.</p><Link className="fresh-see-all" to="/">Browse all games</Link></div>}
  </main>;
}
