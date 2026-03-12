import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface CountryData {
  name: { common: string; official: string };
  capital?: string[];
  population: number;
  region: string;
  subregion?: string;
  languages?: Record<string, string>;
  currencies?: Record<string, { name: string; symbol: string }>;
  flag: string;
  area: number;
  timezones: string[];
  flags: { png: string; svg: string };
}

export function register(server: McpServer): void {
  server.tool(
    "public_country_info",
    "Get detailed information about a country including population, capital, currency, languages, region, and flag. Accepts country names or ISO codes (e.g., 'Japan', 'JP', 'JPN').",
    {
      name: z
        .string()
        .describe(
          'Country name or ISO code (e.g., "Japan", "JP", "JPN", "United States")',
        ),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ name }) => {
      let data: CountryData[];

      try {
        data = await apiFetch<CountryData[]>(
          `https://restcountries.com/v3.1/alpha/${encodeURIComponent(name)}`,
        );
      } catch {
        data = await apiFetch<CountryData[]>(
          `https://restcountries.com/v3.1/name/${encodeURIComponent(name)}`,
        );
      }

      if (!data || data.length === 0) {
        return {
          structuredContent: { error: "Country not found" },
          content: [
            {
              type: "text" as const,
              text: `No country found matching "${name}". Try a full name (e.g., "Japan") or ISO code (e.g., "JP").`,
            },
          ],
        };
      }

      const country = data[0];
      const languages = country.languages
        ? Object.values(country.languages).join(", ")
        : "N/A";
      const currencies = country.currencies
        ? Object.values(country.currencies)
            .map((c) => `${c.name} (${c.symbol})`)
            .join(", ")
        : "N/A";

      const result = {
        name: country.name.common,
        official_name: country.name.official,
        capital: country.capital?.join(", ") ?? "N/A",
        population: country.population,
        region: country.region,
        subregion: country.subregion ?? "N/A",
        languages,
        currencies,
        flag: country.flag,
        area_km2: country.area,
        timezones: country.timezones,
      };

      const text = `${result.flag} ${result.name} (${result.official_name})\nCapital: ${result.capital}\nPopulation: ${result.population.toLocaleString()}\nRegion: ${result.region} / ${result.subregion}\nLanguages: ${result.languages}\nCurrencies: ${result.currencies}\nArea: ${result.area_km2.toLocaleString()} km²\nTimezones: ${result.timezones.join(", ")}`;

      return {
        structuredContent: result,
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
