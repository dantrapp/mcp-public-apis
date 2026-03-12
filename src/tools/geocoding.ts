import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

// Simple throttle to respect Nominatim's 1 req/sec policy
let lastRequestTime = 0;
async function throttle(): Promise<void> {
  const now = Date.now();
  const elapsed = now - lastRequestTime;
  if (elapsed < 1100) {
    await new Promise((r) => setTimeout(r, 1100 - elapsed));
  }
  lastRequestTime = Date.now();
}

interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
  type: string;
  importance: number;
  place_id: number;
  addresstype: string;
}

interface NominatimReverseResult {
  lat: string;
  lon: string;
  display_name: string;
  type: string;
  address: Record<string, string>;
}

export function register(server: McpServer): void {
  server.tool(
    "public_geo_lookup",
    "Convert a place name or address to latitude/longitude coordinates (geocoding). Returns coordinates, full address, and bounding box. Useful as a prerequisite for weather, earthquake, and other location-based tools.",
    {
      query: z
        .string()
        .describe("Place name, address, or location to geocode"),
      limit: z
        .number()
        .min(1)
        .max(5)
        .default(3)
        .describe("Number of results (1-5, default 3)"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ query, limit }) => {
      await throttle();
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=jsonv2&limit=${limit}`;
      const data = await apiFetch<NominatimResult[]>(url);

      const results = data.map((r) => ({
        latitude: parseFloat(r.lat),
        longitude: parseFloat(r.lon),
        display_name: r.display_name,
        type: r.type,
      }));

      const text = results.length
        ? results
            .map(
              (r) =>
                `${r.display_name}\n  Lat: ${r.latitude}, Lon: ${r.longitude} (type: ${r.type})`,
            )
            .join("\n\n")
        : "No results found for that query.";

      return {
        structuredContent: { results },
        content: [{ type: "text" as const, text }],
      };
    },
  );

  server.tool(
    "public_geo_reverse",
    "Convert latitude/longitude coordinates to a human-readable address (reverse geocoding). Returns full address and place name.",
    {
      latitude: z.number().describe("Latitude coordinate"),
      longitude: z.number().describe("Longitude coordinate"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ latitude, longitude }) => {
      await throttle();
      const url = `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=jsonv2`;
      const data = await apiFetch<NominatimReverseResult>(url);

      const result = {
        display_name: data.display_name,
        type: data.type,
        latitude: parseFloat(data.lat),
        longitude: parseFloat(data.lon),
        address: data.address,
      };

      const text = `${result.display_name}\nType: ${result.type}\nCoordinates: ${result.latitude}, ${result.longitude}`;

      return {
        structuredContent: result,
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
