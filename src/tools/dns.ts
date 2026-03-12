import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface DnsResponse {
  Status: number;
  Answer?: Array<{
    name: string;
    type: number;
    TTL: number;
    data: string;
  }>;
  Question: Array<{
    name: string;
    type: number;
  }>;
}

const DNS_TYPES: Record<string, number> = {
  A: 1,
  AAAA: 28,
  CNAME: 5,
  MX: 15,
  NS: 2,
  TXT: 16,
  SOA: 6,
};

export function register(server: McpServer): void {
  server.tool(
    "public_dns_lookup",
    "Perform a DNS lookup for any domain name. Returns DNS records (A, AAAA, CNAME, MX, NS, TXT, SOA). Uses Google's public DNS-over-HTTPS for fast, reliable lookups.",
    {
      domain: z
        .string()
        .describe('Domain name to look up (e.g., "example.com")'),
      type: z
        .enum(["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA"])
        .default("A")
        .describe('DNS record type (default "A")'),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ domain, type }) => {
      const typeNum = DNS_TYPES[type] ?? 1;
      const url = `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${typeNum}`;
      const data = await apiFetch<DnsResponse>(url);

      const records = (data.Answer ?? []).map((a) => ({
        name: a.name,
        type,
        ttl: a.TTL,
        data: a.data,
      }));

      const text = records.length
        ? records
            .map((r) => `${r.name} ${r.type} ${r.ttl}s → ${r.data}`)
            .join("\n")
        : `No ${type} records found for ${domain}.`;

      return {
        structuredContent: { domain, type, records },
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
