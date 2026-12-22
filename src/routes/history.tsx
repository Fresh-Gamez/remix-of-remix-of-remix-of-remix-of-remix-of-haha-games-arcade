import { createFileRoute, Link } from "@tanstack/react-router";
import "../styles/pages/player.css";

export const Route = createFileRoute("/history")({
  head: () => ({ meta: [
    { title: "Game history | Fresh Games" },
    { name: "description", content: "Browse free browser games at Fresh Games. No accounts required." },
    { property: "og:title", content: "Game history | Fresh Games" },
    { property: "og:description", content: "Browse free browser games at Fresh Games. No accounts required." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: HistoryPage,
});

function HistoryPage() {
  return <main className="fresh-history" id="main-content"><h1>History</h1>
    <p>Play history isn’t saved yet. Find your next game in the live catalog.</p>
    <Link to="/">Browse all games</Link></main>;
}
