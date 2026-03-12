import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface PriceData {
  [currency: string]: number;
}

interface CoinPriceResponse {
  [coinId: string]: PriceData;
}

interface SearchResult {
  coins: Array<{
    id: string;
    name: string;
    symbol: string;
    market_cap_rank: number | null;
  }>;
}

export function register(server: McpServer): void {
  server.tool(
    "public_crypto_price",
    "Get current price, market cap, 24h change, and volume for any cryptocurrency. Supports Bitcoin, Ethereum, Solana, and 10,000+ coins. Use CoinGecko IDs (e.g., 'bitcoin', 'ethereum', 'solana'). Use public_crypto_search first if you don't know the ID.",
    {
      ids: z
        .string()
        .describe(
          'Comma-separated CoinGecko IDs (e.g., "bitcoin,ethereum,solana")',
        ),
      currency: z
        .string()
        .default("usd")
        .describe('Target currency code (default "usd")'),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ ids, currency }) => {
      const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=${currency}&include_market_cap=true&include_24hr_vol=true&include_24hr_change=true`;

      const data = await apiFetch<CoinPriceResponse>(url);

      const coins = Object.entries(data).map(([id, info]) => ({
        id,
        price: info[currency],
        market_cap: info[`${currency}_market_cap`],
        volume_24h: info[`${currency}_24h_vol`],
        change_24h_percent: info[`${currency}_24h_change`],
      }));

      const text = coins
        .map(
          (c) =>
            `${c.id}: $${c.price?.toLocaleString()} (24h: ${c.change_24h_percent?.toFixed(2)}%) | MCap: $${c.market_cap?.toLocaleString()} | Vol: $${c.volume_24h?.toLocaleString()}`,
        )
        .join("\n");

      return {
        structuredContent: { coins, currency },
        content: [{ type: "text" as const, text }],
      };
    },
  );

  server.tool(
    "public_crypto_search",
    "Search for a cryptocurrency by name or symbol to find its CoinGecko ID. Use this first if you don't know the exact ID for public_crypto_price.",
    {
      query: z.string().describe("Search query (coin name or symbol)"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ query }) => {
      const url = `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(query)}`;
      const data = await apiFetch<SearchResult>(url);
      const results = data.coins.slice(0, 5).map((c) => ({
        id: c.id,
        name: c.name,
        symbol: c.symbol,
        market_cap_rank: c.market_cap_rank,
      }));

      const text = results
        .map(
          (c) =>
            `${c.name} (${c.symbol}) — ID: ${c.id}, Rank: #${c.market_cap_rank ?? "N/A"}`,
        )
        .join("\n");

      return {
        structuredContent: { results },
        content: [{ type: "text" as const, text: text || "No results found." }],
      };
    },
  );
}
