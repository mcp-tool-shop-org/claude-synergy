---
product: anthropic-sdk-csharp
version: "Anthropic-v13.25.0"
released_at: "2026-12-22"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Anthropic-v13.25.0"
fetched_at: "2026-12-28"
---

# anthropic-sdk-csharp Anthropic-v13.25.0

### Features

* **api:** add schema_enforcement_failed to the beta stop_details types
* **api:** add support for Claude Tag Bundle credentials and domains
* **api:** add support for creating and renaming Claude Tag Bundles
* **api:** add support for resumption and server timeouts

  Send the `resumption-2026-10-08` beta and enable `resumption` to continue a response that stopped at a limit. `server_timeout_minutes` sets how long the server works on a request. In the beta types, `stop_details` is now a union, so check its type before reading a refusal's fields.

* **api:** return the `BetaStopDetails` union from `StopDetails` on beta messages

  Rebuild any library that was built against an earlier version and reads `StopDetails` on a beta message, or it throws `MissingMethodException`. To read a refusal's category:

  ```csharp
  message.StopDetails?.TryPickRefusal(out var refusal) == true ? refusal.Category : null
  ```

* **helpers:** add `BetaAutoResumeHandler` to resume turns that stop early
* **threads:** resume a turn from its token


### Bug Fixes

* **helpers:** keep unknown fields, citations and usage counters, and known deltas of unknown blocks, when aggregating a stream
* **meai:** don't resume IChatClient requests on the caller's synchronization context
* **meai:** keep the container ID when skill tools are added through the beta IChatClient

  When `ChatOptions.Tools` held a skill from `BetaSkillParams.AsAITool()`, the container set through `ChatOptions.RawRepresentationFactory` was replaced, so its ID and other fields were dropped and the request did not reuse that container. The container is now sent whole, with those skills added after its own.
  An expired container ID, which used to be ignored, can now fail the call.
  So can an invalid container ID, or a container field that is malformed or unknown to the API.

* **meai:** send the files in `HostedCodeInterpreterTool.Inputs`

  The `IChatClient` adapters used to ignore `Inputs`. Each `HostedFileContent` in it is now uploaded to the code execution container, and a change to `Inputs` applies from the next user message. A reply records its turn's files in `AdditionalProperties["anthropic:container_uploads"]` of its contents. Keep that property and the files for as long as the chat is in use, or later requests can be refused.
  A reused container gets only the files that the chat hasn't sent before. A request that continues a turn, such as one with tool results, can still upload that turn's files again, over any edits.
  A request with files is billed for execution time even if no code runs.
  A call that sets `Inputs` can now fail if a file is deleted, expired or from another provider, if it sends more than 16 files at once, or if the platform or credential can't use files. With thinking on, it can also fail if the recorded property is dropped, or if `Inputs` is first set inside a function loop.

* **meai:** send tool results the same way after a chat history is loaded from JSON

  After a save and load, the `IChatClient` adapters used to send a string, text, image or document tool result as JSON text, and a failed result without `is_error`. That could make each later request fail with "Invalid `signature` in `thinking` block".
  A reply now records how its request sent these results, in `AdditionalProperties["anthropic:tool_results"]` of its thinking, text or tool calls. Histories saved by earlier versions are sent as before. If an earlier version continues a chat and its reply has thinking, the results before that reply are sent as JSON text again.

* **tools:** continue a paused turn before a new tool runner sends tool changes or a compaction


### Chores

* **docs:** describe how analytics reports round date ranges


### Documentation

* **api:** describe who can set Workspace safeguards_storage to none
* **api:** say when analytics reports withhold a former member's email address
* use Claude Sonnet 5.6 in examples
