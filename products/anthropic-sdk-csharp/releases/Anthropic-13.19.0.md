---
product: anthropic-sdk-csharp
version: "Anthropic-v13.19.0"
released_at: "2026-12-09"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Anthropic-v13.19.0"
fetched_at: "2026-12-14"
---

# anthropic-sdk-csharp Anthropic-v13.19.0

### Features

* **api:** add async tools and Managed Agents custom tool policies

  Adds `status` on tool results, the `wait_20261101` tool and `capabilities.async_tools`. Managed Agents gains `async_tools` on sessions and deployments, and `permission_policy` on custom tools.

* **api:** add Claude Tag Bundle repositories and plugins endpoints
* **api:** add compliance_api_in_use error for compliance settings updates
* **api:** add Connectors, Connector Requests and Connector Request Blocks to the Admin API
* **api:** add cryptanalysis refusal category
* **api:** add error codes for JSON value and document text limits
* **api:** add session error types for images and documents that an agent went on without
* **api:** add support for reading and replacing the IP allowlist
* **api:** add the baa_confirmation_required error to workspace create and update
* **api:** add the inference_geo_required error code to messages
* **api:** add the linked_billing_required error code
* **api:** add the media_download_failed and media_processing_failed error codes
* **api:** name the compliance review case action refusal


### Bug Fixes

* **client:** retry requests whose connection drops while the response body is read

  A request whose connection drops while its response body is read is now sent again, up to `MaxRetries`.
  This can repeat a POST that already succeeded; set `MaxRetries` to 0 to turn retries off.
  Streams and responses read through `WithRawResponse` are not retried.

* **client:** run more than two requests at a time on .NET Framework
* **client:** time out streams that send no data for 5 minutes
* **meai:** send server tool calls and results back in the chat history

  The `IChatClient` adapters used to leave server tool blocks out of follow-up requests. They now send web search, web fetch, code execution and tool search calls and results back. Calls that have their result also go back from a history that was saved as JSON. The beta client also sends MCP and advisor calls and results back.
  Follow-up requests use more input tokens, and saved histories are larger.
  A request that continues a response with finish reason `pause_turn` must declare the same tools as the request that paused. A code execution call that waits runs in a new container, unless you set the response's container through `RawRepresentationFactory`. A call that still waits for its result is sent only from the messages that the client returned, not from copies loaded from JSON. A call waits only after finish reason `pause_turn` or `tool_calls`. If a loaded history ends with the reply that holds such a call, all server tool blocks of that reply are left out, as before. They are also left out when you send the earlier history again after a stream broke, if the call's result had started to arrive.
  To save a loaded history again with your own source-generated `JsonSerializerContext`, add `[JsonSerializable(typeof(JsonElement))]` to it.
  When streaming with the beta client, an MCP call now arrives when it is complete, with its arguments, and advisor results arrive too.
  An advisor result is now a `ToolResultContent`. So is a result of a server tool that this SDK doesn't know, except when streaming, where it is still left out.

* **threads:** keep threading when `thread_not_found` follows a change to the request


### Performance Improvements

* **helpers:** allocate less memory for each structured output call

  `CreateJsonFormat<T>` and `CreateBetaJsonFormat<T>` now infer the schema of `T` once and return the same read-only `Schema` on later calls. `StructuredOutput.Parse<T>(JsonElement)` and `StructuredOutputModel.FromJsonElement<T>` no longer copy the element to a string. For an element with invalid UTF-8, they now throw `JsonException`, not `InvalidOperationException`. They do not throw when `T` has no property for that value, or when that property keeps it as raw JSON (`JsonElement`, `object` or extension data). Reading such a value as a string later throws `InvalidOperationException`.

* **helpers:** allocate less memory for refusal fallback requests with large images and PDFs

  Request bodies that `BetaRefusalFallbackHandler` rewrites no longer escape `+`, `<`, `>`, `&`, `'`, backticks or most non-ASCII text as `\uXXXX`. The JSON means the same.


### Chores

* **api:** remove retired Claude Mythos Preview model
* **docs:** add deprecation messages to deprecated fields
* **docs:** clarify what the Analytics file count includes
* **docs:** clarify when a plugin's skill name is already taken
* **docs:** drop workspace removal advice from telemetry destinations
* **docs:** say that Managed Agents keeps queued messages after an error
* **internal:** build each request before sending it
* **internal:** give each page a function that gets the next page


### Documentation

* **api:** list the supported order_by values for the analytics endpoints
* **api:** name the action that a compliance review case records
* **api:** say what to check when storage_not_ready lasts
* name the current permission for detaching External Storage
