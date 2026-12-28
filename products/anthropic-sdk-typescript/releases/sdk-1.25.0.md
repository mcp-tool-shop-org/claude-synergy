---
product: anthropic-sdk-typescript
version: "sdk-v1.25.0"
released_at: "2026-12-22"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/sdk-v1.25.0"
fetched_at: "2026-12-28"
---

# anthropic-sdk-typescript sdk-v1.25.0

### Features

* **api:** add schema_enforcement_failed to the beta stop_details types
* **api:** add support for Claude Tag Bundle credentials and domains
* **api:** add support for creating and renaming Claude Tag Bundles
* **api:** add support for resumption and server timeouts

  Send the `resumption-2026-10-08` beta and enable `resumption` to continue a response that stopped at a limit. `server_timeout_minutes` sets how long the server works on a request. In the beta types, `stop_details` is now a union, so check its type before reading a refusal's fields.

* **middleware:** add betaAutoResumeMiddleware, which resumes a turn that stops early
* **threads:** resume a turn from its token


### Bug Fixes

* **tools:** continue a paused turn before a tool runner sends tool changes or a compaction


### Performance Improvements

* **threads:** don't serialize every reply on each tool runner turn


### Chores

* **docs:** describe how analytics reports round date ranges


### Documentation

* **api:** describe who can set Workspace safeguards_storage to none
* **api:** say when analytics reports withhold a former member's email address
* use Claude Opus 5.6 and Sonnet 5.6 in examples
