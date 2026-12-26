export async function api(input: FormData | object, signal: AbortSignal, evaluationId: string) {
  const headers = new Headers({
    "Idempotency-Key": evaluationId,
    "X-LoopCredit-Action": "evaluation",
  });
  const multipart = input instanceof FormData;
  if (!multipart) headers.set("Content-Type", "application/json");
  const response = await fetch("/api/practice", {
    method: "POST",
    headers,
    body: multipart ? input : JSON.stringify(input),
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Request interrupted. Please try again.");
  }
  return response;
}

export async function isLive() {
  try {
    const response = await fetch("/api/practice", {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return response.ok && (await response.json()).live === true;
  } catch {
    return false;
  }
}
