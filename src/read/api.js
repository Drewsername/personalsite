// One small fetch wrapper. Errors carry the HTTP status so callers can tell
// "signed out" from "no connection".
export async function api(route, body, base = '/api/read') {
  let res;
  try {
    res = await fetch(base + route, {
      method: body ? 'POST' : 'GET',
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('No connection. Check your internet and try again.'), { status: 0 });
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error || 'Something went wrong.'), { status: res.status });
  return data;
}
