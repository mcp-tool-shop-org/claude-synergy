---
product: mcp-rust-sdk
version: "rmcp-v3.13.0"
released_at: "2026-12-09"
source_url: "https://github.com/modelcontextprotocol/rust-sdk/releases/tag/rmcp-v3.13.0"
fetched_at: "2026-12-14"
---

# mcp-rust-sdk rmcp-v3.13.0

### Added

- *(transport)* add max_line_length to TokioChildProcessBuilder ([#1522](https://github.com/modelcontextprotocol/rust-sdk/pull/1522))

### Fixed

- *(transport)* make transports enable their role ([#1600](https://github.com/modelcontextprotocol/rust-sdk/pull/1600))
- *(server)* reject unissued list cursors ([#1497](https://github.com/modelcontextprotocol/rust-sdk/pull/1497))
- *(transport)* finish a message left in the sink when `SinkStreamTransport` closes ([#1574](https://github.com/modelcontextprotocol/rust-sdk/pull/1574))
- *(handler)* keep RequestContext meta on extract ([#1583](https://github.com/modelcontextprotocol/rust-sdk/pull/1583))
- *(server)* fail a task whose operation panics ([#1596](https://github.com/modelcontextprotocol/rust-sdk/pull/1596))
- *(transport)* keep session with open GET stream ([#1598](https://github.com/modelcontextprotocol/rust-sdk/pull/1598))
- *(server)* withdraw a task input request when its future is dropped ([#1588](https://github.com/modelcontextprotocol/rust-sdk/pull/1588))
- *(transport)* replay only events after Last-Event-ID on resume ([#1578](https://github.com/modelcontextprotocol/rust-sdk/pull/1578))
- *(transport)* honor retry policy and server retry interval on SSE stream errors ([#1572](https://github.com/modelcontextprotocol/rust-sdk/pull/1572))
- *(auth)* preserve OAuthState on failed and wrong-state transitions ([#1586](https://github.com/modelcontextprotocol/rust-sdk/pull/1586))
- *(service)* log request payloads at trace only ([#1562](https://github.com/modelcontextprotocol/rust-sdk/pull/1562))
- *(transport)* fail pending requests promptly on oversized responses ([#1552](https://github.com/modelcontextprotocol/rust-sdk/pull/1552))
- *(transport)* finish a stdio frame whose send future is dropped ([#1558](https://github.com/modelcontextprotocol/rust-sdk/pull/1558))
- *(server)* reject setLevel outside legacy lifecycle ([#1563](https://github.com/modelcontextprotocol/rust-sdk/pull/1563))
- *(transport)* make the session feature build with the server role ([#1559](https://github.com/modelcontextprotocol/rust-sdk/pull/1559))
- *(model)* reject a number beyond f32 in f32 fields ([#1554](https://github.com/modelcontextprotocol/rust-sdk/pull/1554))
- *(transport)* cache tool headers when draining SSE replies ([#1539](https://github.com/modelcontextprotocol/rust-sdk/pull/1539))
- *(test)* accept flattened license symlinks ([#1537](https://github.com/modelcontextprotocol/rust-sdk/pull/1537))
- *(service)* stop progress for a request once its cancellation is read ([#1549](https://github.com/modelcontextprotocol/rust-sdk/pull/1549))
- *(rmcp)* reject null CallToolRequestParams fields and ignore pre-init cancellations ([#1532](https://github.com/modelcontextprotocol/rust-sdk/pull/1532))
- *(model)* preserve choices for optional elicitation enums ([#1550](https://github.com/modelcontextprotocol/rust-sdk/pull/1550))
- *(transport)* keep session alive while a request is in flight ([#1535](https://github.com/modelcontextprotocol/rust-sdk/pull/1535))
- support targets without 64-bit atomics ([#1538](https://github.com/modelcontextprotocol/rust-sdk/pull/1538))

### Other

- *(client)* allow concurrent response cache lookups ([#1545](https://github.com/modelcontextprotocol/rust-sdk/pull/1545))
- *(server)* remove locks from thread-local schema caches ([#1544](https://github.com/modelcontextprotocol/rust-sdk/pull/1544))

### Changed

- *(transport)* the service loop may now drop a `Transport::send` future before it completes while the session continues (a pending progress write of a request the peer cancelled); a transport must not leave a partial message on the wire when its send future is dropped ([#1549](https://github.com/modelcontextprotocol/rust-sdk/pull/1549))
