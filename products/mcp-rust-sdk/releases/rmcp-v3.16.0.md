---
product: mcp-rust-sdk
version: "rmcp-v3.16.0"
released_at: "2026-12-17"
source_url: "https://github.com/modelcontextprotocol/rust-sdk/releases/tag/rmcp-v3.16.0"
fetched_at: "2026-12-28"
---

# mcp-rust-sdk rmcp-v3.16.0

### Added

- *(auth)* let callers set the expected authorization server issuer ([#1678](https://github.com/modelcontextprotocol/rust-sdk/pull/1678))
- *(auth)* discard stored tokens when the authorization server's issuer can't be confirmed ([#1677](https://github.com/modelcontextprotocol/rust-sdk/pull/1677))

### Fixed

- *(client)* reject server-to-client requests on 2026-07-28 ([#1665](https://github.com/modelcontextprotocol/rust-sdk/pull/1665))
- *(transport)* reject duplicate Mcp-Session-Id and MCP-Protocol-Version headers ([#1668](https://github.com/modelcontextprotocol/rust-sdk/pull/1668))
- *(server)* unblock peer use in initialize ([#1647](https://github.com/modelcontextprotocol/rust-sdk/pull/1647))
- *(transport)* stop a launched server when the child process shuts down ([#1653](https://github.com/modelcontextprotocol/rust-sdk/pull/1653))
