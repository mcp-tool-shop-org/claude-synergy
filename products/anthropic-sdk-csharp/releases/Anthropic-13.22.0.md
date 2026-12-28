---
product: anthropic-sdk-csharp
version: "Anthropic-v13.22.0"
released_at: "2026-12-16"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Anthropic-v13.22.0"
fetched_at: "2026-12-28"
---

# anthropic-sdk-csharp Anthropic-v13.22.0

### Features

* **api:** add IAM user and root user caller types for Amazon Bedrock
* **api:** add plugin IDs to organization plugin analytics
* **api:** add support for telemetry destinations outside beta
* **api:** remove deprecated fields from beta telemetry destinations

  The beta telemetry destinations resource no longer sends a beta value by default and has the same fields as the generally available API.

  Read `last_error`, `last_error_at` and `last_success_at` under `delivery_health.traces` instead of directly under `delivery_health`. The API's response to a delete has `telemetry_destination_id` instead of `id`.


### Bug Fixes

* **api:** hide a webhook's new URL in debug output
* **client:** correct the token usage reported for server-side and streamed fallbacks, including on OpenTelemetry spans
* **client:** fall back to IPv4 or IPv6 when the other doesn't respond

  The default `HttpClient` on .NET 8 and later now tries a host's next IP address if one hasn't connected after 250 ms, and uses whichever connects first. If you allowlist IP addresses, include both IPv4 and IPv6 ranges.

* **credentials:** stop processes sharing one login from refreshing each other's tokens in a loop


### Chores

* **client:** keep IPv4-mapped IPv6 addresses reachable
* **docs:** clarify when Compliance Access Keys are accepted
* **docs:** describe plugin retry codes, scan findings and rate limits
* **docs:** name flat fees as a case where the Analytics API model field is null
* **docs:** update field descriptions for Amazon Bedrock
* **internal:** let a handler send a request as a call of its own


### Documentation

* **api:** clarify compaction block descriptions
