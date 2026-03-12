import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

const WEATHER_CODES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snow",
  73: "Moderate snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
};

function weatherDescription(code: number): string {
  return WEATHER_CODES[code] ?? `Unknown (${code})`;
}

interface OpenMeteoResponse {
  current: {
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    precipitation: number;
    weather_code: number;
    wind_speed_10m: number;
  };
  current_units: {
    temperature_2m: string;
    wind_speed_10m: string;
    precipitation: string;
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
  };
  timezone: string;
}

export function register(server: McpServer): void {
  server.tool(
    "public_weather_forecast",
    "Get current weather and 7-day forecast for any location by latitude/longitude. Returns temperature, precipitation, wind speed, and weather conditions. Use public_geo_lookup first if you only have a city name.",
    {
      latitude: z.number().describe("Latitude coordinate (-90 to 90)"),
      longitude: z.number().describe("Longitude coordinate (-180 to 180)"),
      days: z
        .number()
        .min(1)
        .max(7)
        .default(3)
        .describe("Number of forecast days (1-7, default 3)"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ latitude, longitude, days }) => {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&forecast_days=${days}`;

      const data = await apiFetch<OpenMeteoResponse>(url);

      const current = {
        temperature: `${data.current.temperature_2m}${data.current_units.temperature_2m}`,
        feels_like: `${data.current.apparent_temperature}${data.current_units.temperature_2m}`,
        humidity: `${data.current.relative_humidity_2m}%`,
        precipitation: `${data.current.precipitation}${data.current_units.precipitation}`,
        wind_speed: `${data.current.wind_speed_10m}${data.current_units.wind_speed_10m}`,
        conditions: weatherDescription(data.current.weather_code),
      };

      const forecast = data.daily.time.map((date, i) => ({
        date,
        high: `${data.daily.temperature_2m_max[i]}${data.current_units.temperature_2m}`,
        low: `${data.daily.temperature_2m_min[i]}${data.current_units.temperature_2m}`,
        precipitation: `${data.daily.precipitation_sum[i]}${data.current_units.precipitation}`,
        conditions: weatherDescription(data.daily.weather_code[i]),
      }));

      const forecastText = forecast
        .map(
          (d) =>
            `  ${d.date}: ${d.conditions}, ${d.high}/${d.low}, precip ${d.precipitation}`,
        )
        .join("\n");

      const text = `Current: ${current.conditions}, ${current.temperature} (feels like ${current.feels_like}), humidity ${current.humidity}, wind ${current.wind_speed}, precip ${current.precipitation}\nTimezone: ${data.timezone}\n\nForecast:\n${forecastText}`;

      return {
        structuredContent: { current, forecast, timezone: data.timezone },
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
