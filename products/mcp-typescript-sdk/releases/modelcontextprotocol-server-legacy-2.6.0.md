---
product: mcp-typescript-sdk
version: "@modelcontextprotocol/server-legacy@2.6.0"
released_at: "2026-12-17"
source_url: "https://github.com/modelcontextprotocol/typescript-sdk/releases/tag/%40modelcontextprotocol/server-legacy%402.6.0"
fetched_at: "2026-12-28"
---

# mcp-typescript-sdk @modelcontextprotocol/server-legacy@2.6.0

### Patch Changes

- [#3355](https://github.com/modelcontextprotocol/typescript-sdk/pull/3355) [`e22ae49`](https://github.com/modelcontextprotocol/typescript-sdk/commit/e22ae497518559b113d40236c8232886920b10e5) Thanks [@felixweinberger](https://github.com/felixweinberger)! - The Express helper and OAuth handlers used body-parser's default, which decompresses request bodies. SDK clients do not compress request bodies, and the other adapters do not decompress them. Set `inflate: false` for consistency. A request that these parsers handle and that has a `Content-Encoding` other than `identity` now gets 415. In `createMcpExpressApp` this applies to all JSON routes of the app. To accept compressed JSON on a route, mount your own parser for it on an outer Express app, ahead of this one.

- Updated dependencies [[`abf757e`](https://github.com/modelcontextprotocol/typescript-sdk/commit/abf757e9914778291a167837c919cee97a7db75b), [`8a92935`](https://github.com/modelcontextprotocol/typescript-sdk/commit/8a929351e88ba4a6ff3d71a43802bf54cb8893d0), [`8a92935`](https://github.com/modelcontextprotocol/typescript-sdk/commit/8a929351e88ba4a6ff3d71a43802bf54cb8893d0), [`10ed7d2`](https://github.com/modelcontextprotocol/typescript-sdk/commit/10ed7d252fef176fe3531a0d87489ad78f3a9fc8), [`6cccfb2`](https://github.com/modelcontextprotocol/typescript-sdk/commit/6cccfb24e484a847002edb7a6d74a9846bda8bb7)]:
    - @modelcontextprotocol/core@2.6.0
