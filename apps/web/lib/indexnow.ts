/**
 * Optional IndexNow URL update notifier for Bing and participating search engines.
 * Only notifies when INDEXNOW_KEY is explicitly configured in environment variables
 * and only for material additions/updates — never spam unchanged URLs.
 */
export async function submitIndexNow(urls: string[]): Promise<{
  submitted: boolean;
  reason?: string;
  status?: number;
}> {
  const key = process.env.INDEXNOW_KEY?.trim();
  if (!key) {
    return { submitted: false, reason: "missing_env:INDEXNOW_KEY" };
  }
  if (!urls.length) {
    return { submitted: false, reason: "empty_url_list" };
  }

  const host = "www.prorouter.in";
  const body = {
    host,
    key,
    keyLocation: `https://${host}/${key}.txt`,
    urlList: urls.slice(0, 100),
  };

  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });

  return { submitted: res.ok, status: res.status };
}
