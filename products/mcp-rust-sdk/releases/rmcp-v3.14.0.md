---
product: mcp-rust-sdk
version: "rmcp-v3.14.0"
released_at: "2026-12-14"
source_url: "https://github.com/modelcontextprotocol/rust-sdk/releases/tag/rmcp-v3.14.0"
fetched_at: "2026-12-28"
---

# mcp-rust-sdk rmcp-v3.14.0

### Added

- *(transport)* re-export process-wrap for child processes ([#1568](https://github.com/modelcontextprotocol/rust-sdk/pull/1568))
- *(client)* report typed response decode errors ([#1473](https://github.com/modelcontextprotocol/rust-sdk/pull/1473))
- *(auth)* expose the OAuth address policy for custom HTTP clients ([#1633](https://github.com/modelcontextprotocol/rust-sdk/pull/1633))

### Fixed

- *(streamable-http)* wait for the session worker before acknowledging a session close ([#1602](https://github.com/modelcontextprotocol/rust-sdk/pull/1602))
- *(client)* reject elicitation requests for undeclared modes with -32602 ([#1597](https://github.com/modelcontextprotocol/rust-sdk/pull/1597))
- *(client)* skip input handling on the final MRTR round ([#1594](https://github.com/modelcontextprotocol/rust-sdk/pull/1594))
- *(client)* reject unsupported protocol versions in initialize result ([#1603](https://github.com/modelcontextprotocol/rust-sdk/pull/1603))
- *(transport)* skip blank lines in JsonRpcMessageCodec ([#1639](https://github.com/modelcontextprotocol/rust-sdk/pull/1639))
- *(model)* reject non-object params instead of sending an empty object ([#1599](https://github.com/modelcontextprotocol/rust-sdk/pull/1599))
- *(model)* accept float-form schema integers ([#1604](https://github.com/modelcontextprotocol/rust-sdk/pull/1604))
- *(auth)* reject CIMD client IDs with userinfo, fragments or dot segments ([#1626](https://github.com/modelcontextprotocol/rust-sdk/pull/1626))
- *(transport)* answer 404 once a session's worker has quit ([#1637](https://github.com/modelcontextprotocol/rust-sdk/pull/1637))
- *(macros)* drop the r# prefix from default tool and prompt names ([#1619](https://github.com/modelcontextprotocol/rust-sdk/pull/1619))
- *(test)* run the stream recovery pause test on a paused clock ([#1638](https://github.com/modelcontextprotocol/rust-sdk/pull/1638))
- *(auth)* keep explicit default port in advertised issuer ([#1498](https://github.com/modelcontextprotocol/rust-sdk/pull/1498))
- *(transport)* stop keeping a session and GET stream at 2026-07-28 ([#1256](https://github.com/modelcontextprotocol/rust-sdk/pull/1256))
- *(transport)* expose real client info in stateless mode ([#1615](https://github.com/modelcontextprotocol/rust-sdk/pull/1615))
- *(transport)* keep decoding after a skipped line in JsonRpcMessageCodec ([#1629](https://github.com/modelcontextprotocol/rust-sdk/pull/1629))
- *(transport)* answer DELETE for an unknown session with 404 ([#1624](https://github.com/modelcontextprotocol/rust-sdk/pull/1624))
- *(test)* make two tests pass on Windows ([#1618](https://github.com/modelcontextprotocol/rust-sdk/pull/1618))
- *(test)* time out stalled stdio reads per line ([#1616](https://github.com/modelcontextprotocol/rust-sdk/pull/1616))
- *(service)* log service start, not initialize ([#1617](https://github.com/modelcontextprotocol/rust-sdk/pull/1617))
- *(service)* keep cancellation writes from blocking request timeouts ([#1531](https://github.com/modelcontextprotocol/rust-sdk/pull/1531))
- *(transport)* compare integer Mcp-Param headers numerically ([#1593](https://github.com/modelcontextprotocol/rust-sdk/pull/1593))

### Other

- *(transport)* point the line-length error at TokioChildProcessBuilder::max_line_length too ([#1649](https://github.com/modelcontextprotocol/rust-sdk/pull/1649))
- add rmcp-codemode to related projects ([#1632](https://github.com/modelcontextprotocol/rust-sdk/pull/1632))

### Fixed

- *(model)* accept integer bounds written in float form ([#1581](https://github.com/modelcontextprotocol/rust-sdk/issues/1581))
