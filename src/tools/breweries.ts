import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface Brewery {
  id: string;
  name: string;
  brewery_type: string;
  city: string;
  state_province: string;
  country: string;
  website_url: string | null;
  phone: string | null;
  latitude: string | null;
  longitude: string | null;
  street: string | null;
  postal_code: string;
}

export function register(server: McpServer): void {
  server.tool(
    "public_brewery_search",
    "Search for breweries by city, state, name, or type. Returns location, website, and brewery type. Types include: micro, nano, regional, brewpub, large, planning, bar, contract, proprietor, closed.",
    {
      query: z.string().optional().describe("Search term (brewery name)"),
      city: z.string().optional().describe("Filter by city name"),
      state: z.string().optional().describe("Filter by state name"),
      type: z
        .enum([
          "micro",
          "nano",
          "regional",
          "brewpub",
          "large",
          "planning",
          "bar",
          "contract",
          "proprietor",
          "closed",
        ])
        .optional()
        .describe("Filter by brewery type"),
      limit: z
        .number()
        .min(1)
        .max(20)
        .default(5)
        .describe("Maximum number of results (1-20, default 5)"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ query, city, state, type, limit }) => {
      const params = new URLSearchParams({
        per_page: limit.toString(),
      });
      if (query) params.set("by_name", query);
      if (city) params.set("by_city", city);
      if (state) params.set("by_state", state);
      if (type) params.set("by_type", type);

      const url = `https://api.openbrewerydb.org/v1/breweries?${params.toString()}`;
      const data = await apiFetch<Brewery[]>(url);

      const breweries = data.map((b) => ({
        name: b.name,
        type: b.brewery_type,
        city: b.city,
        state: b.state_province,
        country: b.country,
        website: b.website_url,
        phone: b.phone,
        latitude: b.latitude ? parseFloat(b.latitude) : null,
        longitude: b.longitude ? parseFloat(b.longitude) : null,
      }));

      const text = breweries.length
        ? breweries
            .map(
              (b) =>
                `${b.name} (${b.type})\n  ${b.city}, ${b.state}, ${b.country}${b.website ? `\n  ${b.website}` : ""}${b.phone ? ` | ${b.phone}` : ""}`,
            )
            .join("\n\n")
        : "No breweries found matching your criteria.";

      return {
        structuredContent: { breweries },
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
