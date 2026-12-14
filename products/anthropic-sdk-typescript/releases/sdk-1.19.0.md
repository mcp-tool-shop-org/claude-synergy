---
product: anthropic-sdk-typescript
version: "sdk-v1.19.0"
released_at: "2026-12-09"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/sdk-v1.19.0"
fetched_at: "2026-12-14"
---

# anthropic-sdk-typescript sdk-v1.19.0

### Features

* **api:** add async tools and Managed Agents custom tool policies

  Adds `status` on tool results, the `wait_20261101` tool and `capabilities.async_tools`. Managed Agents gains `async_tools` on sessions and deployments, and `permission_policy` on custom tools.

* **api:** add Claude Tag Bundle repositories and plugins endpoints
* **api:** add compliance_api_in_use error for compliance settings updates
* **api:** add Connectors, Connector Requests and Connector Request Blocks to the Admin API
* **api:** add cryptanalysis refusal category
* **api:** add error codes for JSON value and document text limits
* **api:** add session error types for images and documents that an agent went on without
* **api:** add support for reading and replacing the IP allowlist
* **api:** add the baa_confirmation_required error to workspace create and update
* **api:** add the inference_geo_required error code to messages
* **api:** add the linked_billing_required error code
* **api:** add the media_download_failed and media_processing_failed error codes
* **api:** name the compliance review case action refusal
* **client:** support using the client's error classes as types
* support importing package.json from each package


### Bug Fixes

* **client:** end streams that receive no data for 5 minutes

  Set `streamIdleTimeout` on the client or a request to change the limit, or to `null` to turn it off.

* **client:** support bundling for platforms other than node and browser
* **helpers:** throw a clear error when a Zod 3 schema is passed to the Zod helpers
* **streaming:** abort the request as soon as `toReadableStream()` is cancelled
* **threads:** keep threading when `thread_not_found` follows a change to the request
* **types:** type the input of beta server tool use blocks as unknown


### Performance Improvements

* **client:** read large Message Batches results faster


### Chores

* **api:** remove retired Claude Mythos Preview model
* **docs:** add deprecation messages to deprecated fields
* **docs:** clarify what the Analytics file count includes
* **docs:** clarify when a plugin's skill name is already taken
* **docs:** drop workspace removal advice from telemetry destinations
* **docs:** say that Managed Agents keeps queued messages after an error
* **docs:** use valid dates in Analytics API examples
* **internal:** let middleware send a request as a call of its own
* **internal:** use the current names of the tool use block types


### Documentation

* **api:** list the supported order_by values for the analytics endpoints
* **api:** name the action that a compliance review case records
* **api:** say what to check when storage_not_ready lasts
* **computer-use:** have the sample confirm ask before a click, scroll or drag presses a key
* name the current permission for detaching External Storage
* tell contributors to keep documentation out of the README
