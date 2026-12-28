---
product: anthropic-sdk-csharp
version: "Aws-v1.0.5"
released_at: "2026-12-14"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Aws-v1.0.5"
fetched_at: "2026-12-28"
---

# anthropic-sdk-csharp Aws-v1.0.5

### Bug Fixes

* **aws:** make signed GET requests work on .NET Framework

  With SigV4 on .NET Framework, GET calls such as `Models.List` and `Files.List` threw `ProtocolViolationException`, because the client added an empty body. GET requests are now sent without it.
