---
product: anthropic-sdk-typescript
version: "sdk-v1.21.0"
released_at: "2026-12-14"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/sdk-v1.21.0"
fetched_at: "2026-12-28"
---

# anthropic-sdk-typescript sdk-v1.21.0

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
* **types:** accept a plain map for a custom tool's input schema


### Bug Fixes

* **api:** accept null traces when creating telemetry destinations
* **api:** document the storage_quota_exceeded error on Skills uploads
* **client:** keep the API key out of header errors

  The `TypeError` for a header value with a line break or another invalid character now gives the header's name and leaves out the value.

* **helpers:** keep a schema's keywords when its `type` is a list

  The output format helpers treated `{ type: ['object', 'null'], properties: { ... } }` as a schema with no known type. They moved `properties`, `required`, `format` and `minItems` into the description and left out `additionalProperties: false`, so the API rejected a nullable object. Each type named in the list now gets the handling it gets on its own, and `type` is still sent as the list you wrote. Two things are handled as before: a list beside `anyOf`, `oneOf` or `allOf`, and the `items` of a list that names `array`, which stay in the description.

  The schema sent for such a field changes, so answers can change. A property with no `type` under such a field now throws, as it already does under `type: 'object'`.

* **streaming:** throw errors that arrive between reads when iterating MessageStream and BetaMessageStream
* **tools:** delete `old_str` when the memory tool's `str_replace` gets no `new_str`
* **tools:** find an `old_str` that spans lines in the memory tool's `str_replace`
* **tools:** keep every edit when memory tool calls run at the same time

  `BetaLocalFilesystemMemoryTool` now runs `create`, `str_replace`, `insert`, `delete` and `rename` one at a time, in the order they were called.

* **tools:** reject an `old_str` that appears twice on one line in the memory tool's `str_replace`

  It used to replace the first one. An empty `old_str` now only works on an empty file.

* **tools:** reject the tool runner's done() when its loop is left over a failed stream


### Chores

* **api:** deprecate three delivery_health fields on telemetry destinations
* **docs:** clarify when thinking deltas include estimated_tokens
* **internal:** change how the dev container sets TLS for Node.js
* **internal:** keep sq out of the dev container
* **internal:** read boolean client options from the environment in one way
* **internal:** remove an unused lint exception
* **internal:** remove unused Deno build files
* **internal:** rename tracing internals
* **internal:** run the ecosystem tests workflow only in anthropics/anthropic-sdk-typescript
* **internal:** shorten an import alias
* **internal:** shorten two signatures in the tracing module
* **internal:** split up long statements in the logger, tracing and tests
* **internal:** stop a random test failure when a thread resumes as a tool call ends
* **internal:** tidy tests and tool configs
* **internal:** use newer TLS settings in CI
* **internal:** use newer TLS settings in the dev container


### Documentation

* **helpers:** fix the example in the `beta.messages.parse()` doc comment
