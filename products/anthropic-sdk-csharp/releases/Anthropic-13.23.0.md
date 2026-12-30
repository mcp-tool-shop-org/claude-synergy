---
product: anthropic-sdk-csharp
version: "Anthropic-v13.23.0"
released_at: "2026-12-18"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Anthropic-v13.23.0"
fetched_at: "2026-12-28"
---

# anthropic-sdk-csharp Anthropic-v13.23.0

### Features

* **api:** add Claude Science to the product filter of the usage and cost reports
* **api:** add connector file upload and download counts to user analytics
* **api:** add each user's tagged request count to the analytics users report
* **api:** add images in MCP tool results

  Send `mcp-client-2026-11-21` in place of earlier MCP beta headers. In the beta types, the items of `mcp_tool_result` content are now text or image blocks, so code that assumes text needs to check each item's type.

* **api:** add none to Workspace safeguards_storage for zero data retention
* **api:** add organization_mcp_servers_disabled and organization_media_urls_disabled error codes
* **api:** add resource-named ID fields to Claude Tag delete responses and deprecate `id`
* **api:** add the schema_compilation_rate_limit_exceeded error code


### Bug Fixes

* **api:** declare organization_mcp_servers_disabled and organization_media_urls_disabled as 403 errors


### Chores

* **api:** deprecate five webhook event types that are never sent
* **api:** remove deprecated beta header values

  Delete `message-batches-2024-09-24`, `prompt-caching-2024-07-31`, `pdfs-2024-09-25`, `token-counting-2024-11-01`, `token-efficient-tools-2025-02-19`, `extended-cache-ttl-2025-04-11`, `cache-diagnosis-2026-04-07` and `ce-user-management-2026-07-13` from your requests. `files-api-2025-04-14` and `skills-2025-10-02` select the beta response shapes, so pass them as strings until you have followed the [Files API](https://platform.claude.com/docs/en/build-with-claude/files#migrate-from-files-api-2025-04-14) and [Skills](https://platform.claude.com/docs/en/build-with-claude/skills-guide#migrate-from-skills-2025-10-02) migration guides.

* **docs:** clarify sandbox, skill and S3 descriptions on Amazon Bedrock
* **docs:** reword the transcripts_storage_required error description
* **internal:** add file system and process modules
* **internal:** remove unreleased code


### Documentation

* **api:** attaching safeguards storage turns retention on with zero data retention


### Refactors

* **credentials:** read credential and config files through the internal file system module

  A profile name may now contain any character that a file name may, such as a leading dot. On Linux and macOS, a config file is now refused if its group or other users can write it, which is the default mode (0664) where the umask is 002, so run `chmod go-w` on it. A credentials file is now refused if others can execute it, and either one if it belongs to another user who is not root. Before .NET 8, a credentials file that other users can read or change is now refused too. An earlier version of this package may have written one there, so run `chmod 600` on it. A file that is refused, or that this user may not read, now throws a `WorkloadIdentityException`, and an I/O error in a credentials file throws an `AnthropicIOException`.
