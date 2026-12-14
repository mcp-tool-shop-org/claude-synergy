---
product: anthropic-sdk-csharp
version: "Bedrock-v1.1.2"
released_at: "2026-12-09"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Bedrock-v1.1.2"
fetched_at: "2026-12-14"
---

# anthropic-sdk-csharp Bedrock-v1.1.2

### Bug Fixes

* **bedrock:** renew temporary AWS credentials from `FromEnv()`

  `AnthropicBedrockCredentialsHelper.FromEnv()` read the credentials once, so requests failed with a 403 error after temporary ones expired. Credentials from SSO, a container or instance role, `credential_process` or an assumed role (which needs the `AWSSDK.SecurityToken` package) are now renewed. If a renewal fails, the request throws `AnthropicException`, and the wait for a renewal counts toward the client's timeout. Keys stored in environment variables or in a profile file are still read once.

  `FromEnv()` now returns an `AnthropicBedrockPrivateKeyCredentials` only for those stored keys. A cast to that type fails for other sources, including App.config on .NET Framework.


### Performance Improvements

* **bedrock:** allocate less memory for large image and PDF requests

  Request bodies no longer escape `+`, `<`, `>`, `&`, `'`, backticks or most non-ASCII text as `\uXXXX`. The JSON means the same, but a custom `IAnthropicBedrockCredentials` now sees non-ASCII UTF-8 bytes. If it hashes the body as ASCII text, requests with such characters get a wrong signature.
