import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";
import kvNextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/kv-next-tag-cache";

// KV em vez de R2 enquanto o R2 não está ativo na conta (trocar de volta: r2-incremental-cache).
export default defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
  // Renova as páginas com `revalidate` (ex.: home, de hora a hora). Sem isto ficam na versão da última publicação.
  queue: memoryQueue,
  // Faz funcionar o revalidatePath/revalidateTag (até ~60 s a propagar).
  tagCache: kvNextTagCache,
});
