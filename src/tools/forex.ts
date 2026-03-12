import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface ForexResponse {
  base: string;
  date: string;
  rates: Record<string, number>;
}

export function register(server: McpServer): void {
  server.tool(
    "public_forex_rates",
    "Get current or historical foreign exchange rates from the European Central Bank. Supports 30+ currencies including USD, EUR, GBP, JPY, CHF, CAD, AUD, and more.",
    {
      base: z
        .string()
        .default("USD")
        .describe('Base currency code (default "USD")'),
      symbols: z
        .string()
        .optional()
        .describe(
          'Comma-separated target currency codes (e.g., "EUR,GBP,JPY"). Omit for all currencies.',
        ),
      date: z
        .string()
        .optional()
        .describe(
          "Historical date in YYYY-MM-DD format. Omit for latest rates.",
        ),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ base, symbols, date }) => {
      const endpoint = date || "latest";
      const params = new URLSearchParams();
      params.set("base", base);
      if (symbols) params.set("symbols", symbols);

      const url = `https://api.frankfurter.app/${endpoint}?${params.toString()}`;
      const data = await apiFetch<ForexResponse>(url);

      const rateLines = Object.entries(data.rates)
        .map(([currency, rate]) => `  ${currency}: ${rate}`)
        .join("\n");

      const text = `Base: ${data.base} | Date: ${data.date}\nRates:\n${rateLines}`;

      return {
        structuredContent: { ...data } as Record<string, unknown>,
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
