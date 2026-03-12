import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface WikiSummary {
  title: string;
  extract: string;
  description?: string;
  thumbnail?: { source: string; width: number; height: number };
  content_urls: {
    desktop: { page: string };
    mobile: { page: string };
  };
  type: string;
}

export function register(server: McpServer): void {
  server.tool(
    "public_wikipedia_summary",
    "Get a concise summary of any Wikipedia article. Returns the introductory extract, thumbnail image, and article URL. Good for quick factual lookups.",
    {
      title: z
        .string()
        .describe("Wikipedia article title or search term"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ title }) => {
      const encoded = encodeURIComponent(title.replace(/ /g, "_"));
      const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`;
      const data = await apiFetch<WikiSummary>(url);

      const result = {
        title: data.title,
        description: data.description,
        extract: data.extract,
        thumbnail_url: data.thumbnail?.source,
        article_url: data.content_urls.desktop.page,
        type: data.type,
      };

      const text = `${result.title}${result.description ? ` — ${result.description}` : ""}\n\n${result.extract}\n\nRead more: ${result.article_url}${result.thumbnail_url ? `\nThumbnail: ${result.thumbnail_url}` : ""}`;

      return {
        structuredContent: result,
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
