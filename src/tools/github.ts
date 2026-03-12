import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface GithubRepo {
  full_name: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  language: string | null;
  license: { spdx_id: string; name: string } | null;
  created_at: string;
  updated_at: string;
  homepage: string | null;
  default_branch: string;
  topics: string[];
}

export function register(server: McpServer): void {
  server.tool(
    "public_github_repo",
    "Get public information about a GitHub repository — stars, forks, language, description, open issues, and last update. No authentication required (rate limited to 60 req/hr).",
    {
      owner: z.string().describe("Repository owner or organization"),
      repo: z.string().describe("Repository name"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ owner, repo }) => {
      const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
      const data = await apiFetch<GithubRepo>(url);

      const result = {
        full_name: data.full_name,
        description: data.description,
        stars: data.stargazers_count,
        forks: data.forks_count,
        open_issues: data.open_issues_count,
        language: data.language,
        license: data.license?.spdx_id ?? "N/A",
        created: data.created_at,
        updated: data.updated_at,
        homepage: data.homepage,
        default_branch: data.default_branch,
        topics: data.topics,
      };

      const text = `${result.full_name}\n${result.description ?? "(no description)"}\n\nStars: ${result.stars.toLocaleString()} | Forks: ${result.forks.toLocaleString()} | Issues: ${result.open_issues}\nLanguage: ${result.language ?? "N/A"} | License: ${result.license}\nCreated: ${result.created} | Updated: ${result.updated}${result.homepage ? `\nHomepage: ${result.homepage}` : ""}${result.topics.length ? `\nTopics: ${result.topics.join(", ")}` : ""}`;

      return {
        structuredContent: result,
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
