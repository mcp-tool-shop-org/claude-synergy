---
product: anthropic-sdk-csharp
version: "Vertex-v1.0.7"
released_at: "2026-12-10"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Vertex-v1.0.7"
fetched_at: "2026-12-14"
---

# anthropic-sdk-csharp Vertex-v1.0.7

### Bug Fixes

* **deps:** require System.Text.Json 10.0.16

  This version fixes CVE-2026-128145. An app that pins System.Text.Json, System.Text.Encodings.Web or System.IO.Pipelines below 10.0.16 gets build error NU1605 until it raises the pin. On .NET Framework, this also applies to Microsoft.Bcl.AsyncInterfaces.
