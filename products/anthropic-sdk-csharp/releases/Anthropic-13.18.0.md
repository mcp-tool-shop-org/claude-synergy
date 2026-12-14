---
product: anthropic-sdk-csharp
version: "Anthropic-v13.18.0"
released_at: "2026-12-07"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Anthropic-v13.18.0"
fetched_at: "2026-12-14"
---

# anthropic-sdk-csharp Anthropic-v13.18.0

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

* **client:** hide sensitive values in ToString()

  A property that the API marks as sensitive now prints `REDACTED` in `ToString()`. Read its value from the property.

* **client:** raise the connection error when a download loses its connection

  Reading a response's body now raises `AnthropicIOException` when the connection drops, where it raised `HttpIOException` or `HttpRequestException`. An error response whose body is cut off raises the exception for its status.

* **credentials:** raise the connection error when a token request loses its connection

  A token request for workload identity or a saved login now raises `AnthropicIOException` when its connection fails, where it raised `WorkloadIdentityException`. Code that catches `WorkloadIdentityException` for a failed connection should catch `AnthropicIOException` instead. A client call now retries a token request that fails this way, up to `MaxRetries`.

* **deps:** require System.Text.Json 10.0.13

  An app that pins System.Text.Json below 10.0.13 gets build error NU1605 until it raises the pin.

* **pagination:** auto-paging continues past an empty page while last_id is set
* **tools:** don't run tools for a turn that the caller takes over

  When you call `SetParams()` or `PushMessages()` while handling a message, the beta tool runner no longer runs that message's tool calls.


### Performance Improvements

* **client:** speed up deserialization of unions

  Unions now read their JSON the way models already do.
  If you deserialize a union with your own `JsonSerializerOptions`, `AllowDuplicateProperties = false` no longer rejects a repeated property name inside the union, and a custom `JsonConverter<JsonElement>` is no longer consulted for the union's value.
  Reads through the client are unaffected.


### Chores

* **docs:** clarify that a service account's roles limit its org:admin token
* **docs:** clarify when a user profile can be deleted
* **docs:** correct the availability note on the project usage endpoint
* **docs:** reword Claude Code managed settings descriptions
* **docs:** update telemetry destination descriptions


### Documentation

* **api:** say which user a compliance review item's actor names
