---
product: anthropic-sdk-typescript
version: "sdk-v1.16.0"
released_at: "2026-12-01"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/sdk-v1.16.0"
fetched_at: "2026-12-05"
---

# anthropic-sdk-typescript sdk-v1.16.0

### Features

* **api:** add support for Claude Managed Agents on Amazon Bedrock
* **api:** add the storage_not_ready error code
* **tools:** add `maxConcurrentCalls` to the session tool runner and the environment worker

  With a value above 1, or `null` for no limit, the calls of different session threads run concurrently. Calls still run one at a time by default.


### Bug Fixes

* **environments:** claim a work item before serving it and do not stop items whose lease was lost

  - The poller's `autoStop` now sends a force stop.
  - `handleItem()` logs a failure instead of throwing it if the lease was lost. `run()` resolves when its signal was aborted.
  - Memory files are also uploaded when the session goes idle, and the skills of subagents are downloaded too. Of two skills with one name, the first is kept (was the last).

* **tools:** kill what the `bash` tool's shell started, and save long output to a file

  - A timeout or an abort kills the shell and its background jobs. Once a shell has ended, `bash` refuses calls until one passes `restart`.
  - A command may run for 295 seconds (was 120). Output is stdout and then stderr (stderr first for a failed command), cut after 30,000 characters (was the last 100 KiB), with the path of a file that has the rest.
  - `read` asks for a `view_range` above 110,000 bytes (was 256 KiB).
  - `new BashSession()` throws if the shell cannot start.

* **tools:** run only the session tool calls that the session is waiting on

  - The `signal` of a running tool is aborted when the session no longer accepts its result or the runner stops. The tool timeout is 325 seconds (was 120).
  - `bash` keeps one shell for each session thread.
  - A permanent API error from reading the session, such as the 404 for a deleted session, is thrown.

* **tools:** wait at most 150 seconds for a cancelled tool when the session tool runner stops
