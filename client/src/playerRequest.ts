export async function playerRequest<T>(path: string, body?: object): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55_000);
  try {
    const res = await fetch('/api/player' + (path ? '/' + path : ''), {
      method: body ? 'POST' : 'GET', signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined, cache: 'no-store'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? '계정을 확인하지 못했어요.');
    return data;
  } catch (e) {
    if (e instanceof Error && e.name === 'Error') throw e;
    throw new Error('서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
  } finally { clearTimeout(timer); }
}
