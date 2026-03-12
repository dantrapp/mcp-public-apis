import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface Holiday {
  date: string;
  localName: string;
  name: string;
  countryCode: string;
  fixed: boolean;
  global: boolean;
  counties: string[] | null;
  types: string[];
}

export function register(server: McpServer): void {
  server.tool(
    "public_holidays",
    'Get public holidays for any country and year. Supports 100+ countries. Use ISO 3166-1 alpha-2 country codes (e.g., "US", "DE", "JP", "GB", "FR").',
    {
      country_code: z
        .string()
        .describe(
          'ISO 3166-1 alpha-2 country code (e.g., "US", "DE", "JP")',
        ),
      year: z
        .number()
        .optional()
        .describe("Year (default: current year)"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ country_code, year }) => {
      const y = year ?? new Date().getFullYear();
      const url = `https://date.nager.at/api/v3/PublicHolidays/${y}/${country_code.toUpperCase()}`;
      const data = await apiFetch<Holiday[]>(url);

      const holidays = data.map((h) => ({
        date: h.date,
        name: h.name,
        local_name: h.localName,
        types: h.types,
        global: h.global,
        counties: h.counties,
      }));

      const text = holidays
        .map(
          (h) =>
            `${h.date}: ${h.name}${h.local_name !== h.name ? ` (${h.local_name})` : ""} [${h.types.join(", ")}]`,
        )
        .join("\n");

      return {
        structuredContent: { country_code, year: y, holidays },
        content: [{ type: "text" as const, text: text || "No holidays found." }],
      };
    },
  );
}
