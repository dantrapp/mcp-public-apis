import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface ApodResponse {
  title: string;
  explanation: string;
  url: string;
  hdurl?: string;
  media_type: string;
  date: string;
  copyright?: string;
}

interface SunResponse {
  results: {
    sunrise: string;
    sunset: string;
    solar_noon: string;
    day_length: number;
    civil_twilight_begin: string;
    civil_twilight_end: string;
    nautical_twilight_begin: string;
    nautical_twilight_end: string;
    astronomical_twilight_begin: string;
    astronomical_twilight_end: string;
  };
  status: string;
}

export function register(server: McpServer): void {
  server.tool(
    "public_nasa_apod",
    "Get NASA's Astronomy Picture of the Day — includes a high-resolution space image and expert explanation. Great for science content, education, and inspiration.",
    {
      date: z
        .string()
        .optional()
        .describe("Date in YYYY-MM-DD format. Omit for today's picture."),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ date }) => {
      const apiKey = process.env.NASA_API_KEY || "DEMO_KEY";
      const params = date ? `&date=${date}` : "";
      const url = `https://api.nasa.gov/planetary/apod?api_key=${apiKey}${params}`;
      const data = await apiFetch<ApodResponse>(url);

      const result = {
        title: data.title,
        date: data.date,
        explanation: data.explanation,
        url: data.url,
        hdurl: data.hdurl,
        media_type: data.media_type,
        copyright: data.copyright,
      };

      const text = `${result.title} (${result.date})\n${result.media_type === "image" ? `Image: ${result.url}` : `Video: ${result.url}`}\n\n${result.explanation}${result.copyright ? `\n\nCopyright: ${result.copyright}` : ""}`;

      return {
        structuredContent: result,
        content: [{ type: "text" as const, text }],
      };
    },
  );

  server.tool(
    "public_sun_times",
    "Get sunrise, sunset, solar noon, and day length for any location and date. Also returns civil, nautical, and astronomical twilight times. Use public_geo_lookup to get coordinates from a city name.",
    {
      latitude: z.number().describe("Latitude coordinate"),
      longitude: z.number().describe("Longitude coordinate"),
      date: z
        .string()
        .optional()
        .describe("Date in YYYY-MM-DD format. Omit for today."),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ latitude, longitude, date }) => {
      const dateParam = date || "today";
      const url = `https://api.sunrise-sunset.org/json?lat=${latitude}&lng=${longitude}&date=${dateParam}&formatted=0`;
      const data = await apiFetch<SunResponse>(url);
      const r = data.results;

      const dayHours = Math.floor(r.day_length / 3600);
      const dayMinutes = Math.floor((r.day_length % 3600) / 60);

      const result = {
        sunrise: r.sunrise,
        sunset: r.sunset,
        solar_noon: r.solar_noon,
        day_length: `${dayHours}h ${dayMinutes}m`,
        day_length_seconds: r.day_length,
        civil_twilight: {
          begin: r.civil_twilight_begin,
          end: r.civil_twilight_end,
        },
        nautical_twilight: {
          begin: r.nautical_twilight_begin,
          end: r.nautical_twilight_end,
        },
        astronomical_twilight: {
          begin: r.astronomical_twilight_begin,
          end: r.astronomical_twilight_end,
        },
      };

      const text = `Sunrise: ${r.sunrise}\nSunset: ${r.sunset}\nSolar noon: ${r.solar_noon}\nDay length: ${result.day_length}\nCivil twilight: ${r.civil_twilight_begin} — ${r.civil_twilight_end}\nNautical twilight: ${r.nautical_twilight_begin} — ${r.nautical_twilight_end}\nAstronomical twilight: ${r.astronomical_twilight_begin} — ${r.astronomical_twilight_end}`;

      return {
        structuredContent: result,
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
