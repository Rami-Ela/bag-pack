// Session expired or revoked: full reload drops the cached data of the previous user.
function redirectIfUnauthorized(res: Response) {
  if (res.status === 401) window.location.assign("/login");
}

export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  redirectIfUnauthorized(res);
  if (!res.ok) throw new Error(`GET ${url} failed with ${res.status}`);
  return res.json();
}

// Throws on any non-2xx answer, so an optimistic update is rolled back instead of
// taking an error body for a success.
export async function sendJson<T = unknown>(
  url: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  redirectIfUnauthorized(res);
  if (!res.ok) throw new Error(`${method} ${url} failed with ${res.status}`);
  // A DELETE answers 204 with no body.
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
