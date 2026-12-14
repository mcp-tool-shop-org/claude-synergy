---
product: anthropic-sdk-csharp
version: "Bedrock-v1.1.3"
released_at: "2026-12-10"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Bedrock-v1.1.3"
fetched_at: "2026-12-14"
---

# anthropic-sdk-csharp Bedrock-v1.1.3

### Bug Fixes

* **bedrock:** read keys from a custom AWS credentials provider once in `FromEnv()`

  As in 1.1.1, `AnthropicBedrockCredentialsHelper.FromEnv()` now reads the keys once when they come from an `AWSCredentials` class that is not part of `AWSSDK.Core`, or from a role that is assumed with such a class. This includes classes from other AWS packages. Requests are signed with the keys that this call read. Call `FromEnv()` again after they expire. Keys from SSO, a container or instance role, `credential_process` or a role in a profile are still renewed.

* **deps:** require System.Text.Json 10.0.16

  This version fixes CVE-2026-128145. An app that pins System.Text.Json, System.Text.Encodings.Web or System.IO.Pipelines below 10.0.16 gets build error NU1605 until it raises the pin. On .NET Framework, this also applies to Microsoft.Bcl.AsyncInterfaces.
