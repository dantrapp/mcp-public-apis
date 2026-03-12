import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface HNItem {
  id: number;
  title: string;
  url?: string;
  score: number;
  by: string;
  descendants: number;
  time: number;
}

export function register(server: McpServer): void {
  server.tool(
    "public_hackernews_top",
    "Get top stories currently on the Hacker News front page with titles, scores, URLs, and comment counts. Great for discovering trending tech news and discussions.",
    {
      count: z
        .number()
        .min(1)
        .max(30)
        .default(10)
        .describe("Number of stories to fetch (1-30, default 10)"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ count }) => {
      const ids = await apiFetch<number[]>(
        "https://hacker-news.firebaseio.com/v0/topstories.json",
      );

      const topIds = ids.slice(0, count);
      const stories = await Promise.all(
        topIds.map((id) =>
          apiFetch<HNItem>(
            `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
          ),
        ),
      );

      const results = stories.map((s) => ({
        title: s.title,
        url: s.url ?? `https://news.ycombinator.com/item?id=${s.id}`,
        score: s.score,
        author: s.by,
        comments: s.descendants ?? 0,
        time: new Date(s.time * 1000).toISOString(),
        hn_url: `https://news.ycombinator.com/item?id=${s.id}`,
      }));

      const text = results
        .map(
          (s, i) =>
            `${i + 1}. ${s.title} (${s.score} pts, ${s.comments} comments)\n   ${s.url}`,
        )
        .join("\n\n");

      return {
        structuredContent: { stories: results },
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
