---
product: anthropic-sdk-csharp
version: "Anthropic-v13.17.0"
released_at: "2026-12-03"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Anthropic-v13.17.0"
fetched_at: "2026-12-05"
---

# anthropic-sdk-csharp Anthropic-v13.17.0

### Features

* **api:** add the beta analytics list of projects in the new projects experience
* **api:** add the organization_url_fetch_disabled error code


### Bug Fixes

* **client:** don't blame the connection when an upload stream can't be read
* **client:** name the host and the cause in connection error messages
* **client:** percent-encode query strings with uppercase hex digits

  The raw URL and the `url.query` and `url.full` span attributes change case: `%5b` becomes `%5B`. Decoded values stay the same.

* **client:** return null when a null enum converts to a nullable enum type
* **client:** throw when a null number or boolean enum converts to its raw value
* **client:** use the API's error message, not the whole response body, as the error message
* **streaming:** raise the connection error when a JSONL stream's connection drops

  A connection that drops while a JSONL stream such as message batch results is read used to end the iteration with .NET's own `System.IO.IOException`, which is an `HttpIOException` on .NET 8 and later.
  The iteration now ends with `AnthropicIOException`, after the complete lines that arrived, and the original exception is at the end of its `InnerException` chain, inside an `HttpRequestException`.
  Code that catches `IOException` around such a stream should catch `AnthropicIOException` instead.
  The request is not sent again.

* **streaming:** raise the connection error when a stream's connection drops

  A connection that drops while a stream is read used to end the iteration with .NET's own `System.IO.IOException`, which is an `HttpIOException` on .NET 8 and later.
  The iteration now ends with `AnthropicIOException`, and the original exception is at the end of its `InnerException` chain, inside an `HttpRequestException`.
  Code that catches `IOException` around a stream should catch `AnthropicIOException` instead.
  The request is not sent again.


### Performance Improvements

* **client:** speed up deserialization of large responses
* **client:** use less memory and time to build requests
* **helpers:** parse structured output text once in `Parsed()`


### Chores

* **docs:** clarify what a federation rule's match must contain


### Documentation

* **api:** clarify that max_tokens applies to each model call
* **api:** clarify when SCIM-provisioned RBAC groups can be changed
* **api:** say to retry storage_not_ready in a minute
