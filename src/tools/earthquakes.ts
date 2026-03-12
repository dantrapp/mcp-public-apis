import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface USGSResponse {
  features: Array<{
    properties: {
      mag: number;
      place: string;
      time: number;
      url: string;
      tsunami: number;
      type: string;
    };
    geometry: {
      coordinates: [number, number, number];
    };
  }>;
  metadata: {
    count: number;
    title: string;
  };
}

export function register(server: McpServer): void {
  server.tool(
    "public_earthquakes_recent",
    "Get recent earthquake data worldwide or near a specific location. Returns magnitude, location, depth, and time. Optionally filter by location radius and minimum magnitude.",
    {
      min_magnitude: z
        .number()
        .default(4.0)
        .describe("Minimum earthquake magnitude (default 4.0)"),
      days: z
        .number()
        .min(1)
        .max(30)
        .default(7)
        .describe("Look back period in days (1-30, default 7)"),
      latitude: z
        .number()
        .optional()
        .describe("Center point latitude for radius search"),
      longitude: z
        .number()
        .optional()
        .describe("Center point longitude for radius search"),
      radius_km: z
        .number()
        .default(500)
        .describe(
          "Search radius in km, only used with latitude/longitude (default 500)",
        ),
      limit: z
        .number()
        .min(1)
        .max(50)
        .default(10)
        .describe("Maximum number of results (1-50, default 10)"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ min_magnitude, days, latitude, longitude, radius_km, limit }) => {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
      const startTime = startDate.toISOString().split("T")[0];

      const params = new URLSearchParams({
        format: "geojson",
        minmagnitude: min_magnitude.toString(),
        starttime: startTime,
        limit: limit.toString(),
        orderby: "magnitude",
      });

      if (latitude !== undefined && longitude !== undefined) {
        params.set("latitude", latitude.toString());
        params.set("longitude", longitude.toString());
        params.set("maxradiuskm", radius_km.toString());
      }

      const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?${params.toString()}`;
      const data = await apiFetch<USGSResponse>(url);

      const earthquakes = data.features.map((f) => ({
        magnitude: f.properties.mag,
        place: f.properties.place,
        time: new Date(f.properties.time).toISOString(),
        longitude: f.geometry.coordinates[0],
        latitude: f.geometry.coordinates[1],
        depth_km: f.geometry.coordinates[2],
        tsunami: f.properties.tsunami === 1,
        detail_url: f.properties.url,
      }));

      const text = earthquakes.length
        ? earthquakes
            .map(
              (e) =>
                `M${e.magnitude} — ${e.place} (${e.time})\n  Depth: ${e.depth_km} km | Tsunami: ${e.tsunami ? "Yes" : "No"}\n  ${e.detail_url}`,
            )
            .join("\n\n")
        : "No earthquakes found matching your criteria.";

      return {
        structuredContent: {
          count: data.metadata.count,
          earthquakes,
        },
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
