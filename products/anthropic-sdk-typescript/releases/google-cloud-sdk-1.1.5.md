---
product: anthropic-sdk-typescript
version: "google-cloud-sdk-v1.1.5"
released_at: "2026-12-07"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/google-cloud-sdk-v1.1.5"
fetched_at: "2026-12-14"
---

# anthropic-sdk-typescript google-cloud-sdk-v1.1.5

### Bug Fixes

* **client:** raise APIConnectionError when a Google token request loses its connection

  A request to Google for an access token used to raise google-auth-library's `GaxiosError` when its connection dropped.
  It now raises `APIConnectionError`, with that error as its `cause`.
  A token request that Google refuses still raises `GaxiosError`.
