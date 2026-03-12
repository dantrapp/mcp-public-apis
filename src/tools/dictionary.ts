import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface DictionaryEntry {
  word: string;
  phonetic?: string;
  phonetics: Array<{ text?: string; audio?: string }>;
  meanings: Array<{
    partOfSpeech: string;
    definitions: Array<{
      definition: string;
      example?: string;
      synonyms: string[];
      antonyms: string[];
    }>;
    synonyms: string[];
    antonyms: string[];
  }>;
}

export function register(server: McpServer): void {
  server.tool(
    "public_dictionary_lookup",
    "Look up English word definitions, phonetics, synonyms, antonyms, and example usage. Returns multiple meanings organized by part of speech.",
    {
      word: z.string().describe("English word to look up"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ word }) => {
      const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`;
      const data = await apiFetch<DictionaryEntry[]>(url);

      if (!data || data.length === 0) {
        return {
          structuredContent: { error: "Word not found" },
          content: [
            {
              type: "text" as const,
              text: `No definition found for "${word}". Check spelling and try again.`,
            },
          ],
        };
      }

      const entry = data[0];

      const phonetic =
        entry.phonetic ||
        entry.phonetics.find((p) => p.text)?.text ||
        "";
      const audioUrl = entry.phonetics.find((p) => p.audio)?.audio || "";

      const meanings = entry.meanings.map((m) => ({
        part_of_speech: m.partOfSpeech,
        definitions: m.definitions.slice(0, 3).map((d) => ({
          definition: d.definition,
          example: d.example,
        })),
        synonyms: m.synonyms.slice(0, 5),
        antonyms: m.antonyms.slice(0, 5),
      }));

      const text = meanings
        .map((m) => {
          const defs = m.definitions
            .map(
              (d, i) =>
                `  ${i + 1}. ${d.definition}${d.example ? `\n     Example: "${d.example}"` : ""}`,
            )
            .join("\n");
          const syns =
            m.synonyms.length > 0
              ? `\n  Synonyms: ${m.synonyms.join(", ")}`
              : "";
          const ants =
            m.antonyms.length > 0
              ? `\n  Antonyms: ${m.antonyms.join(", ")}`
              : "";
          return `[${m.part_of_speech}]\n${defs}${syns}${ants}`;
        })
        .join("\n\n");

      const header = `${entry.word} ${phonetic}${audioUrl ? ` (audio: ${audioUrl})` : ""}`;

      return {
        structuredContent: {
          word: entry.word,
          phonetic,
          audio_url: audioUrl,
          meanings,
        },
        content: [{ type: "text" as const, text: `${header}\n\n${text}` }],
      };
    },
  );
}
