---
product: anthropic-sdk-typescript
version: "vertex-sdk-v1.1.4"
released_at: "2026-11-30"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/vertex-sdk-v1.1.4"
fetched_at: "2026-12-05"
---

# anthropic-sdk-typescript vertex-sdk-v1.1.4

### Bug Fixes

* **vertex:** refuse the Admin API with a clear error

  `organization` is no longer on the type of `AnthropicVertex['beta']`, and reading it throws an `AnthropicError`.
