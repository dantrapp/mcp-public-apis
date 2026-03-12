#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { register as registerWeather } from "./tools/weather.js";
import { register as registerCrypto } from "./tools/crypto.js";
import { register as registerForex } from "./tools/forex.js";
import { register as registerGeocoding } from "./tools/geocoding.js";
import { register as registerCountries } from "./tools/countries.js";
import { register as registerNews } from "./tools/news.js";
import { register as registerIp } from "./tools/ip.js";
import { register as registerAstronomy } from "./tools/astronomy.js";
import { register as registerEarthquakes } from "./tools/earthquakes.js";
import { register as registerHolidays } from "./tools/holidays.js";
import { register as registerDictionary } from "./tools/dictionary.js";
import { register as registerWikipedia } from "./tools/wikipedia.js";
import { register as registerNpm } from "./tools/npm.js";
import { register as registerGithub } from "./tools/github.js";
import { register as registerDns } from "./tools/dns.js";
import { register as registerQrcode } from "./tools/qrcode.js";
import { register as registerFood } from "./tools/food.js";
import { register as registerBreweries } from "./tools/breweries.js";
import { register as registerBooks } from "./tools/books.js";

const server = new McpServer({
  name: "mcp-public-apis",
  version: "0.1.0",
});

// Register all tools
registerWeather(server);
registerCrypto(server);
registerForex(server);
registerGeocoding(server);
registerCountries(server);
registerNews(server);
registerIp(server);
registerAstronomy(server);
registerEarthquakes(server);
registerHolidays(server);
registerDictionary(server);
registerWikipedia(server);
registerNpm(server);
registerGithub(server);
registerDns(server);
registerQrcode(server);
registerFood(server);
registerBreweries(server);
registerBooks(server);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("mcp-public-apis server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
