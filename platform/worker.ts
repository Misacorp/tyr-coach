// Where Cloudflare starts. Its runtime refuses a file that exports anything else.
import { type Env, hosted } from "./hosted.ts";

export default {
  async fetch(request: Request, env: Env) {
    try {
      return await hosted(request, env);
    } catch {
      // Nothing about the request goes into an answer or a log.
      return new Response(null, { status: 503 });
    }
  },
};
