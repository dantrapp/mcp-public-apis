import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { apiFetch } from "../http.js";
import { READ_ONLY_ANNOTATIONS } from "../types.js";

interface MealDBResponse {
  meals: Array<Record<string, string | null>> | null;
}

function parseMealIngredients(
  meal: Record<string, string | null>,
): Array<{ ingredient: string; measure: string }> {
  const ingredients: Array<{ ingredient: string; measure: string }> = [];
  for (let i = 1; i <= 20; i++) {
    const ingredient = meal[`strIngredient${i}`];
    const measure = meal[`strMeasure${i}`];
    if (ingredient && ingredient.trim()) {
      ingredients.push({
        ingredient: ingredient.trim(),
        measure: measure?.trim() || "",
      });
    }
  }
  return ingredients;
}

export function register(server: McpServer): void {
  server.tool(
    "public_meal_search",
    "Search for meal recipes by name. Returns ingredients, instructions, category, cuisine, and image. Powered by TheMealDB.",
    {
      query: z.string().describe("Meal name to search for"),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ query }) => {
      const url = `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(query)}`;
      const data = await apiFetch<MealDBResponse>(url);

      if (!data.meals) {
        return {
          structuredContent: { results: [] },
          content: [
            {
              type: "text" as const,
              text: `No meals found for "${query}".`,
            },
          ],
        };
      }

      const meals = data.meals.slice(0, 3).map((m) => {
        const ingredients = parseMealIngredients(m);
        const instructions = m.strInstructions ?? "";
        return {
          name: m.strMeal ?? "",
          category: m.strCategory ?? "",
          area: m.strArea ?? "",
          instructions:
            instructions.length > 500
              ? instructions.slice(0, 500) + "..."
              : instructions,
          image: m.strMealThumb ?? "",
          ingredients,
        };
      });

      const text = meals
        .map((m) => {
          const ingredientList = m.ingredients
            .map((i) => `  - ${i.measure} ${i.ingredient}`)
            .join("\n");
          return `${m.name} (${m.area} — ${m.category})\nImage: ${m.image}\n\nIngredients:\n${ingredientList}\n\nInstructions: ${m.instructions}`;
        })
        .join("\n\n---\n\n");

      return {
        structuredContent: { results: meals },
        content: [{ type: "text" as const, text }],
      };
    },
  );
}
