---
product: mcp-rust-sdk
version: "rmcp-v3.17.0"
released_at: "2026-12-22"
source_url: "https://github.com/modelcontextprotocol/rust-sdk/releases/tag/rmcp-v3.17.0"
fetched_at: "2026-12-28"
---

# mcp-rust-sdk rmcp-v3.17.0

### Added

- *(auth)* require the callback issuer when authorization is on another origin ([#1717](https://github.com/modelcontextprotocol/rust-sdk/pull/1717))
- *(auth)* complete a code exchange only for the server the authorization started with ([#1703](https://github.com/modelcontextprotocol/rust-sdk/pull/1703))

### Fixed

- *(auth)* honor redirect_uri in OAuthState::request_scope_upgrade ([#1652](https://github.com/modelcontextprotocol/rust-sdk/pull/1652))
- *(auth)* stop a token endpoint from matching a recorded issuer ([#1709](https://github.com/modelcontextprotocol/rust-sdk/pull/1709))
- *(macros)* default server info to the caller's crate ([#1711](https://github.com/modelcontextprotocol/rust-sdk/pull/1711))
- *(macros)* honor cfg on tool and prompt routes ([#1607](https://github.com/modelcontextprotocol/rust-sdk/pull/1607))

### Other

- bump Rust toolchain to 1.99 ([#1730](https://github.com/modelcontextprotocol/rust-sdk/pull/1730))
- maintain a top-level SDK changelog with release-plz ([#1719](https://github.com/modelcontextprotocol/rust-sdk/pull/1719))
- move the contribution guide to the repository root ([#1718](https://github.com/modelcontextprotocol/rust-sdk/pull/1718))
