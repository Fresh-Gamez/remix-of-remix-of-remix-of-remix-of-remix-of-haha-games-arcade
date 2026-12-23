import { X } from "lucide-react";
import type { CatalogGameSummary } from "../lib/catalog-shared";
import { GameCard } from "./game-card";

export function RecentGameCard({ game, index, onRemove }: {
  game: CatalogGameSummary; index: number; onRemove: (slug: string) => void;
}) {
  return <div className="fresh-recent-card">
    <GameCard game={game} index={index} />
    <button type="button" className="fresh-remove-recent" aria-label={`Remove ${game.title} from history`}
      onClick={() => onRemove(game.slug)}><X size={16} aria-hidden="true" /></button>
  </div>;
}