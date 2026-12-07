"use client";

import { Avatar } from "@heroui/react";
import { initials } from "@/lib/format";

/** The token's CoinGecko logo, or its initials when it has none. */
export function TokenLogo({
  image,
  symbol,
  size = "sm",
}: {
  image: string | null;
  symbol: string;
  size?: "sm" | "md";
}) {
  return (
    <Avatar size={size} className="shrink-0">
      {image ? <Avatar.Image src={image} alt="" /> : null}
      <Avatar.Fallback className="text-[10px] font-semibold">{initials(symbol)}</Avatar.Fallback>
    </Avatar>
  );
}
