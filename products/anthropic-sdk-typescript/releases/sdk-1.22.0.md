---
product: anthropic-sdk-typescript
version: "sdk-v1.22.0"
released_at: "2026-12-16"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/sdk-v1.22.0"
fetched_at: "2026-12-28"
---

# anthropic-sdk-typescript sdk-v1.22.0

### Features

* **api:** add IAM user and root user caller types for Amazon Bedrock
* **api:** add plugin IDs to organization plugin analytics
* **api:** add support for telemetry destinations outside beta
* **api:** remove deprecated fields from beta telemetry destinations

  The beta telemetry destinations resource no longer sends a beta value by default and has the same fields as the generally available API.

  Read `last_error`, `last_error_at` and `last_success_at` under `delivery_health.traces` instead of directly under `delivery_health`. The API's response to a delete has `telemetry_destination_id` instead of `id`.


### Bug Fixes

* **aws:** don't reuse fallback credentials in place of a named profile's
* **client:** correct the token usage reported for server-side and streamed fallbacks, including on OpenTelemetry spans


### Chores

* **deps:** bump vite and cross-spawn in the dev lockfile
* **deps:** update the AWS dependencies of the Bedrock and AWS packages
* **docs:** clarify when Compliance Access Keys are accepted
* **docs:** describe plugin retry codes, scan findings and rate limits
* **docs:** name flat fees as a case where the Analytics API model field is null
* **docs:** update field descriptions for Amazon Bedrock
* **docs:** use us-east-1 in the External Storage region examples
* **internal:** add a cache for temporary credentials
* **internal:** add a script that updates the lockfile
* **internal:** generate the clients for other platforms
* **internal:** remove unused dev dependencies
* **internal:** set up the dev container's TLS before its features
* **internal:** update code owners
* **internal:** update what the dev container installs


### Documentation

* **api:** clarify compaction block descriptions
