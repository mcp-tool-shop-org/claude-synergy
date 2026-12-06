---
product: anthropic-sdk-typescript
version: "sdk-v1.17.0"
released_at: "2026-12-03"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/sdk-v1.17.0"
fetched_at: "2026-12-05"
---

# anthropic-sdk-typescript sdk-v1.17.0

### Features

* **api:** add the beta analytics list of projects in the new projects experience
* **api:** add the organization_url_fetch_disabled error code
* **client:** throw CredentialsError when no credentials are found


### Bug Fixes

* **client:** name the host, cause and timeout in connection error messages
* **client:** resend a request in the async context of the call that made it
* **client:** retry when the connection drops part-way through a response

  A connection that drops while a response body is read used to fail the call at once with the runtime's own error, which on Node is `TypeError: terminated`.
  The request is now sent again, as after other connection errors and within `maxRetries`, and once retries run out the call raises `APIConnectionError` with the original error as its `cause`.
  This applies where the drop is reported as a `TypeError`, as on Node; a runtime or a custom `fetch` that reports it another way still fails the call at once with that error.
  This can repeat a POST that already succeeded, because the response that was cut may have been a 2xx; set `maxRetries: 0` on the client or on the request to turn it off.
  The request is not sent again when the response has `x-should-retry: false`, after `.asResponse()`, or for a stream or a binary response.

* **client:** stop a kept promise from holding on to the request body
* **client:** use the API's error message, not the whole response body, as the error message

  The message also shows the error code, request ID, request path and error type, then any further error details. `APIError` has a new `request` property with the method and URL of the failed request. On a client that rewrites the URL, such as the Bedrock and Vertex clients, both show the URL that was requested.

* **credentials:** keep a base URL's password out of token endpoint errors
* **deps:** keep standardwebhooks below 1.4.0

  1.4.0 makes bundles that esbuild builds as ESM for Node crash when they load.

* **helpers:** keep a description that sits beside a $ref

  The output format helpers dropped a `description` written next to a `$ref`. That is where zod puts `.describe()` on a schema used more than once and, on zod 4.3.2 or newer, on an `.optional()` or `.default()` field. The schema sent for such a field now has it, so answers can change. A changed `output_config.format` also invalidates any prompt cache for that conversation thread, once.

  The SDK now sends these descriptions, so the API can reject one schema that it accepted before: an `allOf` whose members give one key the same `$ref` but different descriptions. It comes from a hand-written schema or, on zod 4.4 or older, from `.and()` of two objects that share a schema. When they don't share it, the API already rejects the different descriptions. Use the same description in each member, or `.extend()` in place of `.and()`.

* **streaming:** raise APIConnectionError when batch results are cut off

  A connection that drops while the results of `messages.batches.results()` are iterated used to raise the runtime's own error, which on Node is `TypeError: terminated`.
  It now raises `APIConnectionError`, with the original error as its `cause`, after every complete result has been yielded.
  Code that looks for the old error around that loop should check for `APIConnectionError` instead.
  The client does not send the request again.

* **streaming:** raise APIConnectionError when the connection drops mid-stream

  A connection that drops while a stream is read used to raise the runtime's own error, which on Node is `TypeError: terminated`, and `messages.stream()` reported it as a plain `AnthropicError` with that message.
  Both now raise `APIConnectionError`, with the original error as its `cause`.
  Code that looks for the old error around a stream should check for `APIConnectionError` instead.
  The client does not send the request again for a stream it has handed to the caller.

* **tools:** give the model the whole error message when the API refuses a tool's result

  The session tool runner's error result has the error's `message`, which also shows the error code, request ID, path, type and details. It had only the status and the API's own message.

* **tools:** refuse a `replace_all` edit whose result is over the file size limit

  This applies to a `replace_all` edit of two or more matches. The limit is `maxFileBytes`, 256 KiB by default, and the file is left unchanged.


### Performance Improvements

* **client:** read Message Batches results faster
* **tools:** read only tool and status events from a session's history
* **tools:** skip unused system/tools serialization in unthreaded tool runs


### Chores

* **docs:** clarify what a federation rule's match must contain
* **docs:** update example request bodies
* **docs:** use example.com in example email addresses
* **tests:** give each ecosystem upload test its own file


### Documentation

* **api:** clarify that max_tokens applies to each model call
* **api:** clarify when SCIM-provisioned RBAC groups can be changed
* **api:** say to retry storage_not_ready in a minute
