import { useEffect, useRef, useState } from "react";
import {
  createFileRoute,
  ErrorComponentProps,
  Link,
  notFound,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUp,
  Expand,
  Gamepad2,
  History,
  Home,
  RefreshCw,
  Shuffle,
  Snowflake,
  Sparkles,
} from "lucide-react";

import { useSuspenseQuery } from "@tanstack/react-query";
import { gamePageQueryOptions } from "../lib/catalog";
import type { Game } from "../lib/games";
import { getGameFrameUrl, GAME_FRAME_SANDBOX } from "../lib/game-embed";
import type { CatalogGameSummary } from "../lib/catalog-shared";
import { GameCard } from "../components/game-card";
import { recordRecentGame } from "../lib/recent-games";
import "../styles/pages/player.css";

export const Route = createFileRoute("/game/$slug")({
  loader: async ({ context, params }) => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(params.slug)) throw notFound();
    return context.queryClient.ensureQueryData(gamePageQueryOptions(params.slug));
  },
  head: ({ loaderData }) => {
    const game = loaderData?.game;
    const title = game ? `${game.title} — Play Online | Fresh Games` : "Game — Fresh Games";
    const description = game?.embedUrl
      ? `Play ${game.title} free in your browser. No download or sign-up required.`
      : `${game?.title ?? "This game"} is not connected for in-site play yet. Discover other playable games on Fresh Games.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        ...(game?.embedUrl ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  component: GameRoute,
  errorComponent: GameError,
  notFoundComponent: GameNotFound,
});

function GameRoute() {
  const { slug } = Route.useParams();
  const { data: { game, related, total } } = useSuspenseQuery(gamePageQueryOptions(slug));
  if (!game) return <main className="game-player-missing"><h1>Game not in the catalog</h1><p>No exact playable source was found for this title. We won’t substitute another game.</p><Link to="/">Browse all games</Link>{related.map((item) => <Link key={item.slug} to="/game/$slug" params={{ slug: item.slug }}>{item.title}</Link>)}</main>;
  return <GamePage key={game.slug} game={game} related={related} total={total} />;
}

function GamePage({ game, related, total }: { game: Game; related: CatalogGameSummary[]; total: number }) {
  const navigate = useNavigate();
  const playerRef = useRef<HTMLDivElement>(null);
  const frameUrl = getGameFrameUrl(game);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState("");
  const [frameFailed, setFrameFailed] = useState(false);
  const [showBackToGame, setShowBackToGame] = useState(false);
  const recorded = useRef(false);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setShowBackToGame(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
    });
    observer.observe(player);
    return () => observer.disconnect();
  }, []);

  const backToGame = () => {
    playerRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
  };

  const playable = frameUrl !== null;

  useEffect(() => {
    if (!frameUrl || frameLoaded || frameFailed) return;
    const timeout = window.setTimeout(() => setFrameFailed(true), 30_000);
    return () => window.clearTimeout(timeout);
  }, [frameUrl, frameLoaded, frameFailed, reloadKey]);

  const replay = () => {
    setFrameFailed(false);
    setFrameLoaded(false);
    setReloadKey((key) => key + 1);
    setNotice("Game reloaded.");
  };

  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await playerRef.current?.requestFullscreen();
    } catch {
      setNotice("Fullscreen is not available in this browser. You can still play in the frame above.");
    }
  };

  const playRandom = () => {
    const choices = related.filter((item) => item.slug !== game.slug);
    const next = choices[Math.floor(Math.random() * choices.length)];
    if (next) void navigate({ to: "/game/$slug", params: { slug: next.slug } });
  };

  return (
    <div className="game-player-shell">
      <main className="game-player-main" id="main-content">
        <Link to="/" className="game-player-back"><ArrowLeft size={17} /> Back to all games</Link>
        <div className="game-player-layout">
        <div className="game-player-primary">
        <section className="game-player-panel" ref={playerRef} aria-label={`${game.title} player`}>
        <div className="game-player-stage">
          <button type="button" className="game-player-exit-fullscreen" onClick={() => void fullscreen()}>Exit fullscreen</button>
          {frameUrl ? (
            <>
              {!frameLoaded && <div className="game-player-loading" role="status"><RefreshCw className="game-player-spin" size={28} /><span>Loading {game.title}…</span></div>}
              <iframe
                key={reloadKey}
                src={frameUrl}
                title={`${game.title} game`}
                className="game-player-frame"
                sandbox={GAME_FRAME_SANDBOX}
                allow="fullscreen; autoplay; accelerometer; gyroscope; gamepad; clipboard-read; clipboard-write; encrypted-media; picture-in-picture; web-share"
                allowFullScreen
                onLoad={() => {
                  setFrameLoaded(true);
                  if (!recorded.current) {
                    recorded.current = true;
                    recordRecentGame(game);
                  }
                }}
                onError={() => setFrameFailed(true)}
              />
            </>
          ) : (
            <div className="game-player-poster">
              {game.thumbnail ? (
                <img src={game.thumbnail} alt={`${game.title} cover`} width="640" height="480" fetchPriority="high" />
              ) : (
                <Gamepad2 className="game-player-placeholder-icon" size={76} aria-hidden="true" />
              )}
              <div className="game-player-poster-shade" />
              <div className="game-player-poster-content">
                <h2>This game is unavailable</h2>
                <p>An eligible in-site source is not available for this exact title. Browse the current catalog instead.</p>
              </div>
            </div>
          )}
          {frameFailed && <div className="game-player-failure" role="alert">
            <h2>This game couldn’t start here</h2>
            <p>The game provider may be unavailable or require a different site. Fresh Games won’t open an external player.</p>
            <button type="button" onClick={replay}>Retry game</button>
            <Link to="/">Choose another game</Link>
          </div>}
        </div>

        <div className="game-player-toolbar" aria-label="Game controls">
          <span className="game-player-toolbar-title">{game.title}</span>
          <button type="button" onClick={() => void fullscreen()} disabled={!frameUrl}><Expand size={18} /> Fullscreen</button>
        </div>
        </section>
        <div className="game-player-heading">
          <div>
            <span className="game-player-category">{game.category}</span>
            <h1>{game.title}</h1>
          </div>
        </div>
        {notice && <p className="game-player-notice" role="status" aria-live="polite">{notice}</p>}

        <section className="game-player-details" aria-labelledby="about-game">
          <div>
            <h2 id="about-game">About this game</h2>
            <p>{game.description || (playable ? `This game is supplied by ${game.provider} and loads within this page. Availability depends on the provider.` : `No exact playable source has been connected for this title.`)}</p>
          </div>
          <dl>
            <div><dt>Category</dt><dd>{game.category}</dd></div>
            <div><dt>Devices</dt><dd>{game.devices}</dd></div>
            {playable && <div><dt>Screen</dt><dd>{game.orientation}</dd></div>}
          </dl>
          {playable && <div className="game-player-instructions"><h3>How to play</h3><p>{game.instructions}</p></div>}
        </section>
        </div>
        <aside className="game-player-recommendations" aria-labelledby="play-next">
          <h2 id="play-next">Play next</h2>
          <div className="game-player-recommendation-grid">
            {related.slice(0, 12).map((item, index) => <GameCard key={item.slug} game={item} index={index} />)}
          </div>
        </aside>
        </div>

        <section className="game-player-related" aria-labelledby="related-games">
          <div className="game-player-section-heading">
            <h2 id="related-games">{playable ? "More games to play" : "Try a playable game"}</h2>
            <span>No sign-up required</span>
          </div>
          <div className="game-player-grid">
            {related.map((item) => (
              <Link key={item.slug} to="/game/$slug" params={{ slug: item.slug }} className="game-player-card">
                <div className="game-player-card-image">
                  {item.thumbnail && <img src={item.thumbnail} alt={item.title} width="320" height="240" loading="lazy" />}
                </div>
                <strong>{item.title}</strong>
                <span>{item.category}</span>
              </Link>
            ))}
          </div>
        </section>
      </main>
      {showBackToGame && <button type="button" className="game-player-back-to-game" onClick={backToGame}><ArrowUp size={20} aria-hidden="true" /> Back to game</button>}
    </div>
  );
}

function GameNotFound() {
  return (
    <main className="game-player-missing">
      <Gamepad2 size={52} />
      <h1>Game not found</h1>
      <p>This game address is not valid.</p>
      <Link to="/">Browse all games</Link>
    </main>
  );
}

function GameError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="game-player-missing">
      <Gamepad2 size={52} />
      <h1>This game page didn’t load</h1>
      <p>{error instanceof Error ? error.message : "Please try loading the page again."}</p>
      <button type="button" onClick={() => { void router.invalidate(); reset(); }}>Try again</button>
      <Link to="/">Back to all games</Link>
    </main>
  );
}
