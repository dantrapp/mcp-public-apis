#!/usr/bin/env node

/**
 * Live integration test — sends real MCP tool/call requests through the server
 * and validates responses parse correctly.
 *
 * Usage: node test-live.mjs
 */

import { spawn } from "child_process";
import { randomUUID } from "crypto";

const SERVER = spawn("node", ["dist/index.js"], {
  stdio: ["pipe", "pipe", "pipe"],
});

let buffer = "";
const pending = new Map(); // id -> { resolve, reject, timer }

SERVER.stdout.on("data", (chunk) => {
  buffer += chunk.toString();
  // MCP uses newline-delimited JSON
  let nl;
  while ((nl = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, timer } = pending.get(msg.id);
        clearTimeout(timer);
        pending.delete(msg.id);
        resolve(msg);
      }
    } catch {
      // ignore non-JSON stderr leaking through
    }
  }
});

SERVER.stderr.on("data", (chunk) => {
  // swallow server logs
});

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = randomUUID();
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Timeout waiting for response to ${method}`));
    }, 30000);
    pending.set(id, { resolve, reject, timer });
    const msg = JSON.stringify({ jsonrpc: "2.0", id, method, params });
    SERVER.stdin.write(msg + "\n");
  });
}

async function callTool(name, args = {}) {
  const resp = await send("tools/call", { name, arguments: args });
  return resp;
}

// ─── Test definitions ───────────────────────────────────────────────

const tests = [
  {
    name: "public_geo_lookup",
    args: { query: "Tokyo" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("Tokyo") || text.includes("35."), "Should contain Tokyo or coordinates");
      assert(!text.includes("Error"), "Should not contain error");
    },
  },
  {
    name: "public_weather_forecast",
    args: { latitude: 35.6762, longitude: 139.6503, days: 1 },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("Temperature") || text.includes("°"), "Should have temperature data");
    },
  },
  {
    name: "public_crypto_price",
    args: { ids: "bitcoin", currency: "usd" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.toLowerCase().includes("bitcoin"), "Should mention bitcoin");
      assert(/\d/.test(text), "Should contain price numbers");
    },
  },
  {
    name: "public_crypto_search",
    args: { query: "ethereum" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.toLowerCase().includes("ethereum") || text.toLowerCase().includes("eth"), "Should find ethereum");
    },
  },
  {
    name: "public_forex_rates",
    args: { base: "USD", symbols: "EUR,GBP" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("EUR"), "Should have EUR rate");
      assert(text.includes("GBP"), "Should have GBP rate");
    },
  },
  {
    name: "public_country_info",
    args: { name: "Japan" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("Japan"), "Should mention Japan");
      assert(text.includes("Tokyo"), "Capital should be Tokyo");
    },
  },
  {
    name: "public_hackernews_top",
    args: { count: 3 },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("http") || text.includes("score"), "Should have story data");
      // Check it returned multiple stories
      const lines = text.split("\n").filter(l => l.trim());
      assert(lines.length >= 3, `Should have at least 3 lines of output, got ${lines.length}`);
    },
  },
  {
    name: "public_ip_lookup",
    args: { ip: "8.8.8.8" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("8.8.8.8"), "Should echo the IP");
      assert(text.toLowerCase().includes("google") || text.includes("AS15169"), "Should identify Google DNS");
    },
  },
  {
    name: "public_nasa_apod",
    args: { date: "2024-01-01" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.length > 50, "APOD should have a substantial description");
      assert(!text.includes("Error"), "Should not contain error");
    },
  },
  {
    name: "public_sun_times",
    args: { latitude: 40.7128, longitude: -74.006, date: "2024-06-21" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.toLowerCase().includes("sunrise"), "Should have sunrise");
      assert(text.toLowerCase().includes("sunset"), "Should have sunset");
    },
  },
  {
    name: "public_earthquakes_recent",
    args: { min_magnitude: 5.0, days: 30, limit: 3 },
    validate(resp) {
      const text = resp.result.content[0].text;
      // Could be "no earthquakes" or actual data — both valid
      assert(text.length > 10, "Should have some response content");
    },
  },
  {
    name: "public_holidays",
    args: { country_code: "US", year: 2025 },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("Christmas") || text.includes("Independence"), "Should have major US holidays");
    },
  },
  {
    name: "public_dictionary_lookup",
    args: { word: "serendipity" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.toLowerCase().includes("serendipity"), "Should have the word");
      assert(text.length > 50, "Should have a definition");
    },
  },
  {
    name: "public_wikipedia_summary",
    args: { title: "TypeScript" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.toLowerCase().includes("typescript") || text.toLowerCase().includes("programming"), "Should be about TypeScript");
    },
  },
  {
    name: "public_npm_package",
    args: { name: "express" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.toLowerCase().includes("express"), "Should mention express");
      assert(/\d+\.\d+/.test(text), "Should have version number");
    },
  },
  {
    name: "public_github_repo",
    args: { owner: "anthropics", repo: "anthropic-sdk-python" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.toLowerCase().includes("anthropic"), "Should mention anthropic");
      assert(/\d/.test(text), "Should have star/fork counts");
    },
  },
  {
    name: "public_trivia_questions",
    args: { count: 2, difficulty: "easy" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("?") || text.includes("Answer"), "Should have questions");
      // Verify HTML entities are decoded
      assert(!text.includes("&amp;"), "HTML entities should be decoded (&amp;)");
      assert(!text.includes("&quot;"), "HTML entities should be decoded (&quot;)");
      assert(!text.includes("&#039;"), "HTML entities should be decoded (&#039;)");
    },
  },
  {
    name: "public_dns_lookup",
    args: { domain: "google.com" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("google") || /\d+\.\d+\.\d+\.\d+/.test(text), "Should have DNS results");
    },
  },
  {
    name: "public_qrcode_generate",
    args: { data: "https://example.com", size: 200 },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("qrserver.com"), "Should have QR code URL");
      assert(text.includes("example.com"), "Should reference the input data");
    },
  },
  {
    name: "public_number_fact",
    args: { number: 42, type: "trivia" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.includes("42"), "Should mention the number");
      assert(text.length > 10, "Should have a fact");
    },
  },
  {
    name: "public_meal_search",
    args: { query: "pasta" },
    validate(resp) {
      const text = resp.result.content[0].text;
      if (text.toLowerCase().includes("no meals")) {
        // API might not find it, that's OK as long as it doesn't crash
        return;
      }
      assert(text.length > 50, "Should have recipe data");
      // Check ingredient parsing worked
      assert(text.toLowerCase().includes("ingredient") || text.includes("-"), "Should list ingredients");
    },
  },
  {
    name: "public_brewery_search",
    args: { city: "Portland" },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.toLowerCase().includes("portland") || text.length > 30, "Should have brewery results");
    },
  },
  {
    name: "public_book_search",
    args: { query: "dune frank herbert", limit: 2 },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.toLowerCase().includes("dune"), "Should find Dune");
    },
  },
  {
    name: "public_geo_reverse",
    args: { latitude: 48.8566, longitude: 2.3522 },
    validate(resp) {
      const text = resp.result.content[0].text;
      assert(text.toLowerCase().includes("paris") || text.toLowerCase().includes("france"), "Should resolve to Paris");
    },
  },
];

// ─── Runner ─────────────────────────────────────────────────────────

function assert(condition, msg) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function run() {
  // Initialize MCP connection
  console.log("Initializing MCP server...\n");
  await send("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "test-harness", version: "0.1.0" },
  });

  const results = { pass: 0, fail: 0, errors: [] };
  const timings = [];

  for (const test of tests) {
    const label = `${test.name}(${JSON.stringify(test.args)})`;
    const start = Date.now();

    try {
      const resp = await callTool(test.name, test.args);
      const elapsed = Date.now() - start;
      timings.push({ name: test.name, ms: elapsed });

      // Check for MCP-level errors
      if (resp.error) {
        throw new Error(`MCP error: ${JSON.stringify(resp.error)}`);
      }

      // Check response has content
      if (!resp.result?.content?.[0]?.text) {
        throw new Error(`No content in response: ${JSON.stringify(resp.result).slice(0, 200)}`);
      }

      // Run tool-specific validation
      test.validate(resp);

      console.log(`  ✅ ${test.name} (${elapsed}ms)`);
      results.pass++;
    } catch (err) {
      const elapsed = Date.now() - start;
      timings.push({ name: test.name, ms: elapsed });
      console.log(`  ❌ ${test.name} (${elapsed}ms)`);
      console.log(`     ${err.message}\n`);
      results.fail++;
      results.errors.push({ tool: test.name, error: err.message });
    }

    // Small delay between tests to respect rate limits (Nominatim, CoinGecko)
    await new Promise((r) => setTimeout(r, 400));
  }

  // ── Summary ──
  console.log("\n" + "═".repeat(60));
  console.log(`RESULTS: ${results.pass} passed, ${results.fail} failed out of ${tests.length} tools`);

  if (results.errors.length > 0) {
    console.log("\nFAILURES:");
    for (const e of results.errors) {
      console.log(`  • ${e.tool}: ${e.error}`);
    }
  }

  // Timing report
  console.log("\nTIMINGS (slowest first):");
  timings.sort((a, b) => b.ms - a.ms);
  for (const t of timings.slice(0, 8)) {
    const bar = "█".repeat(Math.min(Math.ceil(t.ms / 200), 30));
    console.log(`  ${t.name.padEnd(30)} ${String(t.ms).padStart(6)}ms ${bar}`);
  }

  console.log("═".repeat(60));

  SERVER.kill();
  process.exit(results.fail > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error("Test harness crashed:", err);
  SERVER.kill();
  process.exit(2);
});
