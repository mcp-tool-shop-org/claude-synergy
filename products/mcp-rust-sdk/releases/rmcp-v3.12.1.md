---
product: mcp-rust-sdk
version: "rmcp-v3.12.1"
released_at: "2026-12-02"
source_url: "https://github.com/modelcontextprotocol/rust-sdk/releases/tag/rmcp-v3.12.1"
fetched_at: "2026-12-05"
---

# mcp-rust-sdk rmcp-v3.12.1

### Fixed

- *(server)* validate requests served by Router ([#1536](https://github.com/modelcontextprotocol/rust-sdk/pull/1536))
- *(transport)* keep the server SSE retry interval across reconnects ([#1519](https://github.com/modelcontextprotocol/rust-sdk/pull/1519))
- *(server)* advertise Router capabilities in initialize and discover ([#1515](https://github.com/modelcontextprotocol/rust-sdk/pull/1515))
- *(server)* tolerate a client notification during the bootstrap window ([#1506](https://github.com/modelcontextprotocol/rust-sdk/pull/1506))
- *(model)* omit params instead of sending null in custom requests and notifications ([#1517](https://github.com/modelcontextprotocol/rust-sdk/pull/1517))
- *(client)* do not serve stale cache on authoritative MCP errors ([#1521](https://github.com/modelcontextprotocol/rust-sdk/pull/1521))
- *(transport)* reply to oversized stdio requests ([#1471](https://github.com/modelcontextprotocol/rust-sdk/pull/1471))
- *(auth)* accept AS-granted scopes beyond the ID-JAG in EMA flow ([#1481](https://github.com/modelcontextprotocol/rust-sdk/pull/1481))
- *(service)* keep peer messaging active during response drain ([#1524](https://github.com/modelcontextprotocol/rust-sdk/pull/1524))

### Other

- *(deps)* update process-wrap requirement from 10.0 to 11.0 ([#1542](https://github.com/modelcontextprotocol/rust-sdk/pull/1542))
- rename the contribution guide to CONTRIBUTING.md ([#1526](https://github.com/modelcontextprotocol/rust-sdk/pull/1526))
- *(deps)* update jsonwebtoken requirement from 11 to 12 ([#1541](https://github.com/modelcontextprotocol/rust-sdk/pull/1541))
- *(rmcp)* cover _meta alongside custom and tool fields in ServerResult ([#1197](https://github.com/modelcontextprotocol/rust-sdk/pull/1197))
- add rmcp-apps to the extending rmcp list ([#1502](https://github.com/modelcontextprotocol/rust-sdk/pull/1502))
- mount Streamable HTTP examples with route_service ([#1490](https://github.com/modelcontextprotocol/rust-sdk/pull/1490))
