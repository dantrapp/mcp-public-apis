import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

export function register(server: McpServer): void {
  server.tool(
    "public_qrcode_generate",
    "Generate a QR code image URL for any text, URL, or data. Returns a direct link to the QR code PNG image. No API call needed — constructs the URL directly.",
    {
      data: z.string().describe("Text, URL, or data to encode in the QR code"),
      size: z
        .number()
        .min(50)
        .max(1000)
        .default(300)
        .describe("Image size in pixels, square (50-1000, default 300)"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ data, size }) => {
      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(data)}`;

      const text = `QR Code generated for: "${data}"\nSize: ${size}x${size}px\nImage URL: ${qrUrl}`;

      return {
        structuredContent: {
          data,
          size: `${size}x${size}`,
          image_url: qrUrl,
        },
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
