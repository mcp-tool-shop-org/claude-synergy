---
product: anthropic-sdk-typescript
version: "sdk-v1.18.0"
released_at: "2026-12-07"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/sdk-v1.18.0"
fetched_at: "2026-12-14"
---

# anthropic-sdk-typescript sdk-v1.18.0

### Features

* **api:** add plugin_id to organization skills analytics
* **api:** add policy attestations and eligibility lists to beta user profiles

  The beta user profiles resource no longer sends a beta value by default and has the same fields as the generally available resource, plus policy_attestations. It keeps the enrollment URL method.

  Added: policy_attestations, eligibility list methods (list, retrieve, download), programs, enforcement_status, enforcement_actions and a filter on enforcement status when listing.

  Removed: trust_grants and its type, external_id and external_user_onboarded_at. Use programs, external_user_details.reference_id and external_user_details.onboarded_at.

  To read or write policy_attestations, pass the beta value platform-efs-attestation-2026-11-05. Each value is an object, or null to withdraw it. The eligibility list methods send that beta value themselves. Passing user-profiles-2026-08-18 or user-profiles-2026-09-04 returns that older format, which these types do not describe.

* **api:** add storage_capacity_reached error code on workspaces
* **api:** add typed errors for the eligibility list methods
* **api:** add user_profile_ids filter to list workspaces


### Bug Fixes

* **client:** finish a call whose middleware stops reading a parsed stream early
* **client:** hide sensitive values when a response is printed

  A response property that the API marks as sensitive now prints `REDACTED` in `console.log` and `util.inspect`. Reading it still returns its value.

* **client:** let middleware retry after a timeout, and stop retrying errors that middleware or `prepareRequest` throws
* **client:** raise APIConnectionError when a connection drops on Cloudflare Workers or Bun 1.3

  On these runtimes, a connection that dropped part-way through a response raised the runtime's own error, and the request was not retried.
  It now raises `APIConnectionError`, with the original error as its `cause`, and is retried as on other runtimes.
  On every runtime, `Stream.fromReadableStream()` now raises it too when the stream that it reads is cut off.
  `APIConnectionError` is also an `APIError`. Code that reconnects unless the error is an `APIError` should check for `APIConnectionError` first.

* **client:** raise APIConnectionError when a token request loses its connection

  A request for an access token, for workload identity federation or a saved login, used to raise `WorkloadIdentityError` when it couldn't reach the token endpoint, and the runtime's own error, which on Node is `TypeError: terminated`, when the connection dropped part-way through the response.
  It now raises `APIConnectionError`, with the original error as its `cause`.
  The `cause` is left out if the request never got a response and the base URL holds an `@`, because the error can quote the URL and its password.
  Code that catches `WorkloadIdentityError` to handle a failed connection should check for `APIConnectionError` instead.
  A token request that the token endpoint refuses still raises `WorkloadIdentityError`.

* **client:** trace when the application has another version of `@opentelemetry/api`

  If two versions of `@opentelemetry/api` are installed, for example 1.9 for your OpenTelemetry packages and 1.10 for the SDK, the SDK could create no spans and send no trace context headers. It now uses the tracer provider, context manager and propagator that your application registered, so those spans and headers start after upgrading. To disable them, pass `openTelemetry: false` to the client or set `ANTHROPIC_OPEN_TELEMETRY=false`.

* **environments:** fail a `write` or `edit` that the memory store does not save

  In the environment worker, a `write` or `edit` of a memory file now uploads the content first. If the store refuses it, another session changed the memory, or the store does not confirm the upload within 30 seconds, the call returns an error with the reason. The change is then not made to the file. After a conflict, the worker downloads the other session's version at once. If the store saved an upload that it did not confirm, the next sync downloads that version.

  The call also fails for the store's `.anthropic-memory-store` file under any spelling of its name, a path with a backslash, and a folder that lost that file. A memory whose name is another spelling of `.anthropic-memory-store` no longer syncs. A memory file written by `write` or `edit` is readable only by its owner.

  After the first download, each try of a background sync request now times out after 30 seconds, even if the client's `timeout` is longer.

* **environments:** protect memory folders and read-only directories from paths with another spelling

  Some disks find a file under several spellings of its name. The macOS default ignores letter case, for example. A `write` or `edit` now fails for a path that the disk puts in a memory folder or in one of `readOnlyRoots` under another spelling. While one of those folders cannot be looked up, every `write` and `edit` fails. On a disk that ignores letter case, a write to `NOTE.md` updates the memory `note.md`.

  On an HFS+ disk, the lookup of `rg` and the `downloadDir` check of `BetaNodeFilePolicy` now also recognize a directory by a name that differs only in characters that the disk ignores.

* **environments:** report memory files that are not saved after `bash`

  After a `bash` command, the environment worker uploads the memory files that changed and waits at most 5 seconds for that. The result of the call then ends with a list of the memory files that are not saved, with the reason for each. A file is listed again only if it or its reason changes.

  An uploaded memory file now keeps its byte-order mark.

* **pagination:** auto-paging continues past an empty page while last_id is set
* **streaming:** stop an aborted stream from hanging on Node 22
* **tools:** raise APIConnectionError when a skill download loses its connection

  A connection that drops while `extractSkillArchive()` reads the download used to raise the runtime's own error, which on Node is `TypeError: terminated`.
  It now raises `APIConnectionError`, with the original error as its `cause`.
  Code that looks for the old error around that call should check for `APIConnectionError` instead.
  `setupSkills()` still logs the failure and goes on to the next skill.

* **tools:** return images and PDFs from the agent toolset read tool as content blocks

  The `read` tool used to return a PNG, JPEG, GIF, WebP or PDF file as garbled text. It now returns an `image` or `document` block, and takes the media type from the file's first bytes, so a text file named `.png` is still read as text. Two new options on `AgentToolContext` cap the size of these files: `maxImageBase64Bytes` (5 MiB by default) and `maxPdfBytes` (20 MiB by default).

  `read` and `edit` now refuse text that isn't valid UTF-8. `read` used to return it with the invalid bytes replaced, and `edit` used to save the file that way. Both check the whole file, except that a `read` with `view_range` of a file over the size cap checks only the selected lines.


### Chores

* **docs:** clarify that a service account's roles limit its org:admin token
* **docs:** clarify when a user profile can be deleted
* **docs:** correct the availability note on the project usage endpoint
* **docs:** reword Claude Code managed settings descriptions
* **docs:** update telemetry destination descriptions
* **internal:** print an edited copy of a response with its own values
* **tests:** use the API examples' values for maps of any values in generated tests


### Documentation

* **api:** say which user a compliance review item's actor names


### Refactors

* **client:** generate the middleware code
