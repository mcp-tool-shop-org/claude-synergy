---
product: anthropic-sdk-csharp
version: "GoogleCloud-v1.0.5"
released_at: "2026-12-10"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/GoogleCloud-v1.0.5"
fetched_at: "2026-12-14"
---

# anthropic-sdk-csharp GoogleCloud-v1.0.5

### Bug Fixes

* **deps:** require System.Text.Json 10.0.16

  This version fixes CVE-2026-128145. An app that pins System.Text.Json, System.Text.Encodings.Web or System.IO.Pipelines below 10.0.16 gets build error NU1605 until it raises the pin. On .NET Framework, this also applies to Microsoft.Bcl.AsyncInterfaces.
