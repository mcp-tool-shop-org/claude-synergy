---
product: anthropic-sdk-typescript
version: "sdk-v1.20.0"
released_at: "2026-12-10"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/sdk-v1.20.0"
fetched_at: "2026-12-14"
---

# anthropic-sdk-typescript sdk-v1.20.0

### Features

* **api:** add claude.ai Project filtering and grouping to the usage and cost reports
* **api:** add delivery_health.traces to beta telemetry destinations
* **api:** add Project tag filtering and grouping to the usage and cost reports
* **api:** add support for Project tags in the Admin API


### Bug Fixes

* **client:** apply the request timeout to reading the response body
* **client:** record the created resource's ID on spans for union responses
* **credentials:** use `fetchOptions` for token requests

  A proxy or certificate set in `fetchOptions` now also applies when the client signs in with workload identity federation or a profile.

* **middleware:** include the request in errors from streams that ctx.parse() returns


### Chores

* **docs:** clarify plugin usage and unified chat counts in analytics
* **docs:** correct the descriptions of plugin warnings and `reach`

  A warning in a marketplace validation report can be a note that leaves nothing out of the plugin. The descriptions no longer say that every warning is something left out.

  A shell command marked with `!` in the text of a plugin's skills or commands can make the plugin's `reach` `privileged`. The description of `reach` now says so.

* **docs:** simplify descriptions of analytics counts
* **docs:** state the 456-day limit on how far back usage reports can start
* **internal:** fix a test that fails on some random data
* **internal:** support per-branch baselines in breaking change detection
* **internal:** tell reviewers how public names are cased


### Documentation

* **api:** clarify when linked_billing_required is returned
