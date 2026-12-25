// Addresses for one request to S3 each, signed as AWS describes in "Signature
// Version 4". Works on Cloudflare, in Lambda and here, without a package.
export type Keys = {
  id: string;
  secret: string;
  region: string;
  /** Only with keys that expire, such as those of Lambda. */
  token?: string;
};
type Wish = {
  method: "GET" | "PUT" | "DELETE";
  /** Without a query. Its path needs no escaping. */
  address: string;
  /** The request must have exactly these. S3 refuses other values. */
  headers?: Record<string, string>;
  seconds: number;
  now?: Date;
};

const bytes = (text: string) => new TextEncoder().encode(text);
const hex = (buffer: ArrayBuffer) =>
  [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
async function hmac(key: BufferSource, text: string) {
  const algorithm = { name: "HMAC", hash: "SHA-256" };
  const made = await crypto.subtle.importKey("raw", key, algorithm, false, [
    "sign",
  ]);
  return crypto.subtle.sign("HMAC", made, bytes(text));
}
// Stricter than encodeURIComponent, which leaves these alone.
const escape = (text: string) =>
  encodeURIComponent(text).replace(
    /[!'()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );

export async function presign(
  { method, address, headers = {}, seconds, now = new Date() }: Wish,
  keys: Keys,
) {
  const { host, pathname } = new URL(address);
  const time = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const day = time.slice(0, 8);
  const scope = [day, keys.region, "s3", "aws4_request"].join("/");
  const all = Object.entries({ ...headers, host })
    .map(([name, value]) => [name.toLowerCase(), value.trim()])
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const names = all.map(([name]) => name).join(";");
  const query = Object.entries({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": keys.id + "/" + scope,
    "X-Amz-Date": time,
    "X-Amz-Expires": String(seconds),
    ...(keys.token ? { "X-Amz-Security-Token": keys.token } : {}),
    "X-Amz-SignedHeaders": names,
  })
    .map(([name, value]) => escape(name) + "=" + escape(value))
    .join("&");
  const request = [
    method,
    pathname,
    query,
    ...all.map(([name, value]) => name + ":" + value),
    "",
    names,
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const digest = hex(await crypto.subtle.digest("SHA-256", bytes(request)));
  let key: BufferSource = bytes("AWS4" + keys.secret);
  for (const part of scope.split("/")) key = await hmac(key, part);
  const signature = await hmac(
    key,
    ["AWS4-HMAC-SHA256", time, scope, digest].join("\n"),
  );
  return address + "?" + query + "&X-Amz-Signature=" + hex(signature);
}
