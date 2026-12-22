import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Gamepad2 } from "lucide-react";

import type { CatalogGameSummary } from "../lib/catalog-shared";

export function GameCard({ game, index }: { game: CatalogGameSummary; index: number }) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = game.thumbnail && !imageFailed;

  return (
    <Link
      to="/game/$slug"
      params={{ slug: game.slug }}
      className="portal-game-card"
      aria-label={game.title}
      data-testid={`game-card-${game.slug}`}
    >
      <div className="portal-game-card-image">
        {showImage ? (
          <>
            <img
              className="portal-game-card-backdrop"
              src={game.thumbnail ?? undefined}
              alt=""
              aria-hidden="true"
              width={512}
              height={384}
              loading={index === 0 ? "eager" : "lazy"}
              decoding="async"
              onError={() => setImageFailed(true)}
            />
            <img
              className="portal-game-card-foreground"
              src={game.thumbnail ?? undefined}
              alt={game.title}
              width={512}
              height={384}
              loading={index === 0 ? "eager" : "lazy"}
              fetchPriority={index === 0 ? "high" : "auto"}
              decoding="async"
              onError={() => setImageFailed(true)}
            />
          </>
        ) : (
          <Gamepad2 aria-hidden="true" size={42} />
        )}
        <span className="portal-game-card-play">Play now</span>
      </div>
      <div className="fresh-card-caption"><strong>{game.title}</strong>
      <span className="portal-game-card-category">{game.category}</span></div>
    </Link>
  );
}
