---
product: anthropic-sdk-typescript
version: "foundry-sdk-v1.2.1"
released_at: "2026-12-14"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/foundry-sdk-v1.2.1"
fetched_at: "2026-12-28"
---

# anthropic-sdk-typescript foundry-sdk-v1.2.1

### Chores

* **internal:** tidy tests and tool configs


### Documentation

* **readme:** pass a resource name, not a hostname, as `resource`

  The examples passed a hostname, which the client would turn into a base URL that doesn't exist. The "Using Model Deployments" section is gone, because the client has no deployment routing.
