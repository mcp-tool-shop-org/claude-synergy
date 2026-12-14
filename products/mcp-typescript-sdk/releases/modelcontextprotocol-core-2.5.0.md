---
product: mcp-typescript-sdk
version: "@modelcontextprotocol/core@2.5.0"
released_at: "2026-12-08"
source_url: "https://github.com/modelcontextprotocol/typescript-sdk/releases/tag/%40modelcontextprotocol/core%402.5.0"
fetched_at: "2026-12-14"
---

# mcp-typescript-sdk @modelcontextprotocol/core@2.5.0

### Patch Changes

- [#3254](https://github.com/modelcontextprotocol/typescript-sdk/pull/3254) [`bb3111f`](https://github.com/modelcontextprotocol/typescript-sdk/commit/bb3111ff469c167e4ca1c770e9699714ce2dd6c1) Thanks [@ochafik](https://github.com/ochafik)! - The package manifests now declare `sideEffects`, so bundlers can leave out the modules an app does not use. The Cloudflare Workers shim is listed as having side effects, so its schema warm-up is kept. No runtime change.
