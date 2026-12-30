---
product: anthropic-sdk-typescript
version: "sdk-v1.23.0"
released_at: "2026-12-18"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/sdk-v1.23.0"
fetched_at: "2026-12-28"
---

# anthropic-sdk-typescript sdk-v1.23.0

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
* **tools:** keep the agent toolset's file tools in their directories while symlinks change

  `read`, `write`, `edit`, `glob` and `grep` now refuse a path through an absolute symlink, and a name with a control or text-direction character. Relative symlinks that stay inside `workdir`, or inside one of `allowedRoots`, still work. `write` no longer creates a missing directory of `allowedRoots`. The module `tools/agent-toolset/fs-util` is gone.

* **tools:** keep the glob tool and the browser toolset's file policy inside their directories

  `glob` and `betaCheckUploadPath` now refuse a path through an absolute symlink, and `BetaNodeFilePolicy` hides a download behind one. `glob` no longer enters a symlink that a wildcard matches, and leaves out names with a control or text-direction character. Its patterns no longer support `@(a|b)`, `{1..3}` or `[[:alpha:]]`, and one of more than 1,000 characters or alternatives is refused. The agent toolset no longer needs Node 22. `betaCheckUploadPath` also refuses such names, a file that does not exist, a symlink from one upload root into another, a root that is a file and, on Windows, a path that spells a root in another letter case. `BetaNodeFilePolicy` no longer throws for a directory that is a broken symlink.

* **tools:** keep the memory tool and the memory sync inside their folders

  Both now refuse absolute symlinks, and the errors of the memory tool for existing files and paths outside `/memories` have a new text. Memory files with a backslash in their name now sync, and ones with a control or text-direction character no longer do.

* **tools:** read a skill's zip archive in process

  Installing a skill no longer needs `unzip` or `tar`. The installed files are readable only by their owner, and a `skills` directory that is an absolute symlink, or one that leads outside `workdir`, is refused. `extractSkillArchive` takes only zip archives with at most 10,000 files and directories and 1 GiB of content, and `tools/agent-toolset/skills` no longer exports `classifyArchiveListing` and `assertOnlyPlainEntries`.

* **tools:** run ripgrep in the grep tool with a time limit and without the process's environment

  `rg` is stopped after 60 seconds. It gets only the locale, `TZ` and `TMPDIR` from the environment. On Windows, `grep` always uses the built-in search.

* **tools:** stop the `bash` tool's jobs in their own process group too

  The output has no control characters or `\r`, and at most 8 MiB of each of stdout and stderr is kept. `PATH` and the loader's variables, such as `LD_LIBRARY_PATH`, lose their empty and relative entries. `new BashSession()` no longer throws if the shell cannot start: `exec` rejects instead. `exec` refuses a `timeoutMs` below 1 or above 2,147,483,647, and a command with half of a surrogate pair.


### Chores

* **api:** deprecate five webhook event types that are never sent
* **api:** remove deprecated beta header values

  Delete `message-batches-2024-09-24`, `prompt-caching-2024-07-31`, `pdfs-2024-09-25`, `token-counting-2024-11-01`, `token-efficient-tools-2025-02-19`, `extended-cache-ttl-2025-04-11`, `cache-diagnosis-2026-04-07` and `ce-user-management-2026-07-13` from your requests. `files-api-2025-04-14` and `skills-2025-10-02` select the beta response shapes, so pass them as strings until you have followed the [Files API](https://platform.claude.com/docs/en/build-with-claude/files#migrate-from-files-api-2025-04-14) and [Skills](https://platform.claude.com/docs/en/build-with-claude/skills-guide#migrate-from-skills-2025-10-02) migration guides.

* **docs:** clarify sandbox, skill and S3 descriptions on Amazon Bedrock
* **docs:** reword the transcripts_storage_required error description
* **internal:** add file system and process modules
* **internal:** remove unreleased code
* **internal:** use newer TLS and SSH settings in the dev container


### Documentation

* **api:** attaching safeguards storage turns retention on with zero data retention


### Refactors

* **credentials:** read credential and config files through the internal file system module

  A profile name may now contain any character that a file name may, such as a space. A credentials file is now also refused if others can execute it, or if it belongs to another user who is not root, and `loadCredentials` makes the same checks. A config file is refused if other users can change it. For a file that they cannot read or refuse, `loadConfig` and `loadCredentials` throw a `CredentialsError`. On Deno, a profile needs `--allow-sys=uid`.
  `checkCredentialsFileSafety` is no longer exported from `lib/credentials/types`, and the `onSafetyWarning` option is gone.
