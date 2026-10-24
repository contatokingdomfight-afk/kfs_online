import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";

// KV em vez de R2 enquanto o R2 não está ativo na conta (trocar de volta: r2-incremental-cache).
export default defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
});
