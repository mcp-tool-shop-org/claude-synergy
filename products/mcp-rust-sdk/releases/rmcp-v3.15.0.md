---
product: mcp-rust-sdk
version: "rmcp-v3.15.0"
released_at: "2026-12-15"
source_url: "https://github.com/modelcontextprotocol/rust-sdk/releases/tag/rmcp-v3.15.0"
fetched_at: "2026-12-28"
---

# mcp-rust-sdk rmcp-v3.15.0

### Added

- *(deps)* make sha2 optional behind a default feature ([#1508](https://github.com/modelcontextprotocol/rust-sdk/pull/1508))

### Fixed

- *(auth)* read well-known metadata before probing the resource ([#1634](https://github.com/modelcontextprotocol/rust-sdk/pull/1634))
- *(server)* add missing resultType on 2026-07-28 ([#1658](https://github.com/modelcontextprotocol/rust-sdk/pull/1658))
- *(deps)* pin rmcp-macros to exact workspace version ([#1660](https://github.com/modelcontextprotocol/rust-sdk/pull/1660))
- *(transport)* release stdio buffers after large messages ([#1657](https://github.com/modelcontextprotocol/rust-sdk/pull/1657))
- *(auth)* check the issuer of every authorization metadata URL ([#1645](https://github.com/modelcontextprotocol/rust-sdk/pull/1645))

### Other

- *(service)* explain how to bound server startup ([#1635](https://github.com/modelcontextprotocol/rust-sdk/pull/1635))
