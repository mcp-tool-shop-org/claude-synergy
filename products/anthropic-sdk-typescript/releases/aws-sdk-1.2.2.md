---
product: anthropic-sdk-typescript
version: "aws-sdk-v1.2.2"
released_at: "2026-12-16"
source_url: "https://github.com/anthropics/anthropic-sdk-typescript/releases/tag/aws-sdk-v1.2.2"
fetched_at: "2026-12-28"
---

# anthropic-sdk-typescript aws-sdk-v1.2.2

### Bug Fixes

* **aws:** don't reuse fallback credentials in place of a named profile's
* **aws:** reuse temporary AWS credentials across requests

  `AnthropicAws` looked up AWS credentials again for every request, which meant a call to STS, SSO, the container or instance metadata endpoint, or `credential_process` each time. Credentials from the default chain that have an expiry are now kept on the client until five minutes before they expire, and shared with `withOptions()` copies that use the same profile. They are also dropped after a 401 or 403 response: that request still fails, and the next one looks them up again. Requests that start within ten seconds of a pending lookup wait for it.

  A change to `AWS_PROFILE`, `AWS_ROLE_ARN` or similar variables now takes effect at the next lookup, or on a new client. Keys in `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` are still read for every request, and credentials with no expiry are not kept. To control caching yourself, pass `providerChainResolver`, which is still called for every request.


### Chores

* **deps:** update the AWS dependencies of the Bedrock and AWS packages
* **internal:** remove unused dev dependencies
