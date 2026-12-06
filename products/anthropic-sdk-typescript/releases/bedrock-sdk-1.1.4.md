---
product: anthropic-sdk-typescript
version: "bedrock-sdk-v1.1.4"
released_at: "2026-11-30"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/bedrock-sdk-v1.1.4"
fetched_at: "2026-12-05"
---

# anthropic-sdk-typescript bedrock-sdk-v1.1.4

### Bug Fixes

* **bedrock:** refuse the Admin API with a clear error

  `organization` is no longer on the type of `AnthropicBedrock['beta']`, and reading it throws an `AnthropicError`.
