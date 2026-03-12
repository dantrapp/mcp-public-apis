import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface NpmPackage {
  name: string;
  description?: string;
  "dist-tags": { latest: string };
  license?: string;
  homepage?: string;
  repository?: { url?: string } | string;
  versions: Record<string, { dependencies?: Record<string, string> }>;
}

interface NpmDownloads {
  downloads: number;
  package: string;
  start: string;
  end: string;
}

export function register(server: McpServer): void {
  server.tool(
    "public_npm_package",
    "Get information about any npm package — latest version, description, weekly downloads, dependencies, repository URL. Useful for evaluating packages before installing.",
    {
      name: z
        .string()
        .describe('npm package name (e.g., "express", "zod", "react")'),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ name }) => {
      const [meta, downloads] = await Promise.all([
        apiFetch<NpmPackage>(
          `https://registry.npmjs.org/${encodeURIComponent(name)}`,
        ),
        apiFetch<NpmDownloads>(
          `https://api.npmjs.org/downloads/point/last-week/${encodeURIComponent(name)}`,
        ).catch(() => null),
      ]);

      const latestVersion = meta["dist-tags"].latest;
      const latestDeps =
        meta.versions[latestVersion]?.dependencies ?? {};
      const repoUrl =
        typeof meta.repository === "string"
          ? meta.repository
          : meta.repository?.url?.replace(/^git\+/, "").replace(/\.git$/, "") ??
            null;

      const result = {
        name: meta.name,
        latest_version: latestVersion,
        description: meta.description ?? "",
        license: meta.license ?? "N/A",
        homepage: meta.homepage ?? null,
        repository: repoUrl,
        weekly_downloads: downloads?.downloads ?? null,
        dependency_count: Object.keys(latestDeps).length,
      };

      const text = `${result.name}@${result.latest_version}\n${result.description}\nLicense: ${result.license}\nWeekly downloads: ${result.weekly_downloads?.toLocaleString() ?? "N/A"}\nDependencies: ${result.dependency_count}\n${result.homepage ? `Homepage: ${result.homepage}` : ""}${result.repository ? `\nRepo: ${result.repository}` : ""}`;

      return {
        structuredContent: result,
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
