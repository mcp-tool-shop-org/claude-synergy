---
product: anthropic-sdk-csharp
version: "Vertex-v1.0.6"
released_at: "2026-12-09"
source_url: "https://github.com/anthropics/anthropic-sdk-csharp/releases/tag/Vertex-v1.0.6"
fetched_at: "2026-12-14"
---

# anthropic-sdk-csharp Vertex-v1.0.6

### Performance Improvements

* **vertex:** allocate less memory for large image and PDF requests

  Request bodies no longer escape `+`, `<`, `>`, `&`, `'`, backticks or most non-ASCII text as `\uXXXX`. The JSON means the same.
