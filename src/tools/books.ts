import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface OpenLibraryResponse {
  docs: Array<{
    title: string;
    author_name?: string[];
    first_publish_year?: number;
    isbn?: string[];
    cover_i?: number;
    key: string;
    number_of_pages_median?: number;
    subject?: string[];
  }>;
  numFound: number;
}

export function register(server: McpServer): void {
  server.tool(
    "public_book_search",
    "Search for books by title, author, or subject. Returns title, author, publication year, cover image, and Open Library URL. Powered by Open Library's open catalog.",
    {
      query: z
        .string()
        .describe("Search query — title, author name, or ISBN"),
      limit: z
        .number()
        .min(1)
        .max(10)
        .default(5)
        .describe("Maximum number of results (1-10, default 5)"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ query, limit }) => {
      const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${limit}`;
      const data = await apiFetch<OpenLibraryResponse>(url);

      const books = data.docs.map((d) => ({
        title: d.title,
        authors: d.author_name ?? [],
        first_published: d.first_publish_year ?? null,
        isbn: d.isbn?.[0] ?? null,
        cover_url: d.cover_i
          ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`
          : null,
        open_library_url: `https://openlibrary.org${d.key}`,
        pages: d.number_of_pages_median ?? null,
      }));

      const text = books
        .map(
          (b) =>
            `${b.title} by ${b.authors.join(", ") || "Unknown"} (${b.first_published ?? "N/A"})\n  ${b.open_library_url}${b.cover_url ? `\n  Cover: ${b.cover_url}` : ""}`,
        )
        .join("\n\n");

      return {
        structuredContent: { total_found: data.numFound, books },
        content: [
          {
            type: "text" as const,
            text: text || `No books found for "${query}".`,
          },
        ],
      };
    },
  );
}
