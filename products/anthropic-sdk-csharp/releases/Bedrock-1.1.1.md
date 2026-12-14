---
product: anthropic-sdk-csharp
version: "Bedrock-v1.1.1"
released_at: "2026-12-07"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Bedrock-v1.1.1"
fetched_at: "2026-12-14"
---

# anthropic-sdk-csharp Bedrock-v1.1.1

### Bug Fixes

* **deps:** require System.Text.Json 10.0.13

  An app that pins System.Text.Json below 10.0.13 gets build error NU1605 until it raises the pin.
