---
product: anthropic-sdk-csharp
version: "Anthropic-v13.21.0"
released_at: "2026-12-14"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Anthropic-v13.21.0"
fetched_at: "2026-12-28"
---

# anthropic-sdk-csharp Anthropic-v13.21.0

### Features

* **api:** add `skill_id`, `message_batch_id` and similar fields to delete responses and deprecate their `id`
* **api:** add allow_on_chats_and_sessions to Project tag keys
* **api:** add chat and session tags to the usage and cost reports
* **api:** add Claude Meetings to the product filter of the usage and cost reports
* **api:** add named resource IDs such as session_id to webhook event data and deprecate data.id
* **api:** add read-only repositories to Claude Tag Bundles
* **api:** add support for plugins and plugin marketplaces outside beta

  The beta plugins methods and commands no longer send the
  ce-plugins-2026-09-01 beta header, which the API no longer needs.

  In the SDK libraries, for beta callers: the errors and details types for
  plugin_name_taken, registration_pending, scan_failed, scan_pending,
  skill_name_taken and unsupported_charset lose their Beta prefix and move out of
  the beta namespace. Plugin types that were nested under each use are now shared
  named types. An installation setting's target no longer has an
  organization_member variant. Names for the gitlab
  marketplace source and the cli component type now follow each language's
  spelling of GitLab and CLI.

  content_scan.reason is now an enum, and its values change from kebab-case to
  snake_case: credential-exposure becomes credential_exposure. Code that
  compares the old strings stops matching, with no error.

  In the SDK libraries and the CLI, the beta method and command that write a
  plugin's installation setting are renamed from set to update, the name they
  have outside beta.

  Names with the word sha now follow each language's spelling of SHA: commit_sha
  and last_sync_read_sha on plugin marketplaces, and sha on the beta Managed
  Agents commit checkout.

* **api:** add telemetry_destination_id to the telemetry destination delete response and deprecate id
* **api:** add the mcp_server_name_invalid error code
* **api:** filter the API key list by type and principal, list Admin API keys, and add `key_type`
* **api:** read, update and delete Admin API keys
* **api:** report automatic approvals of spend-limit increases
* **client:** add the refusal category to OpenTelemetry spans


### Bug Fixes

* **api:** accept null traces when creating telemetry destinations
* **api:** document the storage_quota_exceeded error on Skills uploads
* **client:** apply the request timeout to reading the response body

  A call whose response body takes longer than `Timeout` now fails and is retried. An error response whose body takes longer throws the exception for its status, with an empty body. The bodies of successful streams, downloads and raw responses are not limited.

* **client:** enable TCP keep-alive on the default HttpClient

  On .NET Framework, this replaces any keep-alive values that your app set for the API's host or for its proxy. To keep yours, pass your own `HttpClient`.

* **client:** trim the API key and keep it out of header errors

  A value of `ApiKey`, `ANTHROPIC_API_KEY` or `AuthToken` that starts or ends with a line break now works. A value with a comma, a stray quote or a line break inside throws a `FormatException` that doesn't contain the key. On .NET Framework and Mono, such a line break now throws instead of being sent.

* **helpers:** add missing message properties to the structured output results

  `StructuredMessage<T>` gains `Diagnostics` and `StopDetails`. `BetaStructuredMessage<T>` gains those two, `ContextManagement` and `InputTransformations`.

* **helpers:** keep the other `OutputConfig` settings in `Create<T>`

  `Create<T>` used to drop settings such as `Effort` from the `OutputConfig` you passed. They are now sent, and only `Format` is replaced.

* **meai:** include `fallback` blocks when streaming with the beta `IChatClient`
* **meai:** send web search citations back and keep streamed text blocks apart

  The `IChatClient` adapters used to leave web search citations out of follow-up requests, and to send a streamed reply's neighboring text blocks as one. Either could make the next request fail with "Invalid `signature` in `thinking` block".
  When streaming, an update now carries an empty `AIContent` between two text blocks that follow each other, so that `ToChatResponse` keeps them apart. Code that reads updates can skip it.
  Trailing whitespace is now trimmed only from the last text of an assistant message, not from every text.

* **meai:** stop adding a second code execution tool to requests that use a skill


### Chores

* **api:** deprecate three delivery_health fields on telemetry destinations
* **docs:** clarify when thinking deltas include estimated_tokens
* **internal:** shorten type references and compare map properties with their expected values in tests
* **internal:** use collection expressions and target-typed new, and lint for both
* **internal:** use collection expressions in hand-written code
