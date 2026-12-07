"use client";

import { toast } from "sonner";
import { useWatchlist } from "@/lib/use-watchlist";

// Toggles a symbol in the visitor's watchlist (stored in this browser's localStorage).
const WatchlistButton = ({
  symbol,
  company,
  type = "button",
  onWatchlistChange,
}: Pick<WatchlistButtonProps, "symbol" | "company" | "type" | "onWatchlistChange">) => {
  const { has, add, remove } = useWatchlist();
  const added = has(symbol);

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (added) {
      remove(symbol);
      toast.success(`${symbol} removed from your watchlist`);
    } else {
      add(symbol, company);
      toast.success(`${symbol} added to your watchlist`);
    }
    onWatchlistChange?.(symbol, !added);
  };

  const label = `${added ? "Remove" : "Add"} ${symbol} ${added ? "from" : "to"} watchlist`;

  if (type === "icon") {
    return (
      <button title={label} aria-label={label} className="watchlist-icon-btn" onClick={handleClick}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill={added ? "#FACC15" : "none"}
          stroke="#FACC15"
          strokeWidth="1.5"
          className="h-6 w-6"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.385a.563.563 0 00-.182-.557L3.04 10.385a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345l2.125-5.111z"
          />
        </svg>
      </button>
    );
  }

  return (
    <button className={`watchlist-btn ${added ? "watchlist-remove" : ""}`} onClick={handleClick}>
      {added ? "Remove from Watchlist" : "Add to Watchlist"}
    </button>
  );
};

export default WatchlistButton;
