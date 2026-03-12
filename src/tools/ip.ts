import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface IpData {
  ip: string;
  city: string;
  region: string;
  country_name: string;
  latitude: number;
  longitude: number;
  timezone: string;
  org: string;
  asn: string;
  postal: string;
}

export function register(server: McpServer): void {
  server.tool(
    "public_ip_lookup",
    "Get geolocation, ISP, and timezone information for an IP address. Omit the IP to look up the current machine's public IP. Returns city, region, country, coordinates, timezone, and ISP.",
    {
      ip: z
        .string()
        .optional()
        .describe("IP address to look up. Omit for current IP."),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ ip }) => {
      const target = ip ? `${ip}/` : "";
      const url = `https://ipapi.co/${target}json/`;
      const data = await apiFetch<IpData>(url);

      const result = {
        ip: data.ip,
        city: data.city,
        region: data.region,
        country: data.country_name,
        latitude: data.latitude,
        longitude: data.longitude,
        timezone: data.timezone,
        isp: data.org,
        asn: data.asn,
        postal: data.postal,
      };

      const text = `IP: ${result.ip}\nLocation: ${result.city}, ${result.region}, ${result.country}\nCoordinates: ${result.latitude}, ${result.longitude}\nTimezone: ${result.timezone}\nISP: ${result.isp} (${result.asn})\nPostal: ${result.postal}`;

      return {
        structuredContent: result,
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
