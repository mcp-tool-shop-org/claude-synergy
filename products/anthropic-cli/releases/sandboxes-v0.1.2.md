---
product: anthropic-cli
version: "sandboxes-v0.1.2"
released_at: "2026-12-09"
source_url: "https://github.com/anthropics/anthropic-cli/releases/tag/sandboxes-v0.1.2"
fetched_at: "2026-12-14"
---

# anthropic-cli sandboxes-v0.1.2

### Bug Fixes

* **sandboxes:** update the sandbox image's ant from 2.5.0 to 2.16.0


### Chores

* bump go sdk to v2.20.0

## Self-hosted sandbox images

```
sha256:93a673064cf8e101084900973207dd27b73472796daac82498b9f14f22b2cea9  us-docker.pkg.dev/anthropic-public-registry/sandboxes/cma-dispatcher:0.1.2
sha256:963388a0b9ea5664c59e6d5c515ae2a968330905331d2d047933f0cc9f2b1b5e  us-docker.pkg.dev/anthropic-public-registry/sandboxes/cma-sandbox:0.1.2
sha256:f4645e421ce7f518d3459c20d1334070e26006050322e70e7625e7d9e589b6d3  us-docker.pkg.dev/anthropic-public-registry/sandboxes/cma-sandbox-source:0.1.2
sha256:49f897bd2b7917ff654a598278e02f1b55f03f798ba6d9b4d1ab668e0b626ff4  us-docker.pkg.dev/anthropic-public-registry/sandboxes/charts/cma-sandboxes:0.1.2
```

`cma-sandbox` carries `ant` 2.16.0. Verify an image or the chart with `gh attestation verify oci://IMAGE@DIGEST --repo anthropics/anthropic-cli --signer-workflow anthropics/anthropic-cli/.github/workflows/publish-sandboxes.yml --source-ref refs/tags/sandboxes-v0.1.2`, where IMAGE is its name without the tag.

