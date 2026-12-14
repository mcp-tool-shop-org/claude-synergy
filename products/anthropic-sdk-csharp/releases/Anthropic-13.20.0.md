---
product: anthropic-sdk-csharp
version: "Anthropic-v13.20.0"
released_at: "2026-12-10"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Anthropic-v13.20.0"
fetched_at: "2026-12-14"
---

# anthropic-sdk-csharp Anthropic-v13.20.0

### Features

* **api:** add claude.ai Project filtering and grouping to the usage and cost reports
* **api:** add delivery_health.traces to beta telemetry destinations
* **api:** add Project tag filtering and grouping to the usage and cost reports
* **api:** add support for Project tags in the Admin API


### Bug Fixes

* **client:** record the created resource's ID on spans for union responses
* **deps:** require System.Text.Json 10.0.16

  This version fixes CVE-2026-128145. An app that pins System.Text.Json, System.Text.Encodings.Web or System.IO.Pipelines below 10.0.16 gets build error NU1605 until it raises the pin. On .NET Framework, this also applies to Microsoft.Bcl.AsyncInterfaces.

* **meai:** report the error text of a failed MCP tool call

  When an `mcp_tool_result` block with `is_error` holds a list of text blocks, the beta `IChatClient` gave its `ErrorContent` a .NET type name as the message. The message is now the text of the blocks, one per line.

* **meai:** send `HostedMcpServerTool` requests that the API accepts

  The beta `IChatClient` used to send a `HostedMcpServerTool` in a form that the API answers with a 400. Each server is now sent under its `ServerName`, with an `mcp_toolset` tool that refers to it.
  `AllowedTools` turns on only the tools it lists. An empty list turns on none.
  An `Authorization` header with a `Bearer` token is sent as the server's authorization token. Any other header throws `AnthropicException`, and so does an `ApprovalMode` other than `NeverRequire`, because the API has no way to honor them.
  To configure the server's tools yourself, leave `AllowedTools` unset and add your own `BetaMcpToolset` with the same server name. It is then the only toolset sent for that server.
  A `BetaMcpToolset` named `"mcp"` that you added to get around the 400 keeps working. The server is then sent under that name, with your toolset.


### Performance Improvements

* **client:** allocate less when deserializing models
* **client:** allocate less when streaming on .NET Framework


### Chores

* **docs:** clarify plugin usage and unified chat counts in analytics
* **docs:** correct the descriptions of plugin warnings and `reach`

  A warning in a marketplace validation report can be a note that leaves nothing out of the plugin. The descriptions no longer say that every warning is something left out.

  A shell command marked with `!` in the text of a plugin's skills or commands can make the plugin's `reach` `privileged`. The description of `reach` now says so.

* **docs:** simplify descriptions of analytics counts
* **docs:** state the 456-day limit on how far back usage reports can start


### Documentation

* **api:** clarify when linked_billing_required is returned
* **client:** say that a passed HttpClient's own timeout cuts off longer requests
