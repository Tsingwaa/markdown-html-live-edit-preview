# Release configuration

The release workflow responds only to a published, non-prerelease GitHub Release. For 1.3.1 the tag must be `v1.3.1`. Its commit must be reachable from main. The workflow never creates a tag or Release.

After tests, one VSIX and its SHA-256 checksum file are attached to that Release. Existing assets are never overwritten. Marketplace jobs use that same artifact and verify its digest.

| Destination | Repository variable | GitHub environment |
| --- | --- | --- |
| Visual Studio Marketplace | PUBLISH_MARKETPLACE | marketplace |
| Open VSX | PUBLISH_OPENVSX | openvsx |

Each destination requires the literal value `true`, a protected tag (`github.ref_protected`) and approval under the applicable environment rules. Configure tag rules for stable tags as well as the environment deployment filter. An environment filter alone does not protect the Git ref.

For Microsoft, bind the existing Tsingwaa publisher to this repository, `.github/workflows/publish.yml` and the `marketplace` environment through trusted publishing. For Open VSX, leave publishing off until the agreement, namespace, protected environment and trusted publishing setup are complete. Both jobs request short-lived OIDC tokens. Neither job provisions a publisher or stores a first-use token.
