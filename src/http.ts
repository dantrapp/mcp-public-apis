const USER_AGENT = "mcp-public-apis/0.1.0";

interface FetchOptions {
  timeout?: number;
  retries?: number;
  headers?: Record<string, string>;
}

export class ApiError extends Error {
  constructor(
    public readonly api: string,
    public readonly statusCode: number,
    message: string,
  ) {
    super(`[${api}] HTTP ${statusCode}: ${message}`);
    this.name = "ApiError";
  }
}

export async function apiFetch<T>(
  url: string,
  options?: FetchOptions,
): Promise<T> {
  const timeout = options?.timeout ?? 8000;
  const retries = options?.retries ?? 1;
  const headers: Record<string, string> = {
    "User-Agent": USER_AGENT,
    Accept: "application/json",
    ...options?.headers,
  };

  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        headers,
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        const apiName = new URL(url).hostname;

        if (response.status >= 500 && attempt < retries) {
          lastError = new ApiError(apiName, response.status, body);
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }

        throw new ApiError(
          apiName,
          response.status,
          `Request failed. ${body ? body.slice(0, 200) : "No response body."}`,
        );
      }

      const data = (await response.json()) as T;
      return data;
    } catch (error) {
      clearTimeout(timer);

      if (error instanceof ApiError) {
        if (attempt < retries && error.statusCode >= 500) {
          lastError = error;
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }
        throw error;
      }

      if (error instanceof DOMException && error.name === "AbortError") {
        const apiName = new URL(url).hostname;
        lastError = new Error(
          `[${apiName}] Request timed out after ${timeout}ms. The API may be slow or unreachable.`,
        );
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }
      }

      if (attempt >= retries) {
        throw lastError ?? error;
      }
      lastError = error as Error;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  throw lastError ?? new Error("Request failed after retries");
}
