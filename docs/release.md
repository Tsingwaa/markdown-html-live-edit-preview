# Release configuration

## Stable releases

1. Update the version in `package.json`, both root version fields in `package-lock.json`, and `CHANGELOG.md`. Write concise release notes in Chinese in `docs/releases/vX.Y.Z.md`. Cover user-visible changes and fixes since the previous public release.
2. Use the version and a brief summary of changes in the pull request and merge message. Merge into the default branch after the extension tests pass. The current workflow checks ancestry against `origin/main`.
3. Publish the GitHub Release from the verified merge commit with the matching tag and the same notes. The workflow responds only to published, non-prerelease releases. It does not create tags or releases.
4. Verify the attached VSIX and checksum. Check each publishing job separately and confirm the version on Open VSX before reporting that the extension can be updated there.

## Distribution

After tests, one VSIX and its SHA-256 checksum file are attached to that Release. Existing assets are never overwritten. Marketplace jobs use that same artifact and verify its digest.

| Destination | Repository variable | GitHub environment |
| --- | --- | --- |
| Visual Studio Marketplace | PUBLISH_MARKETPLACE | marketplace |
| Open VSX | PUBLISH_OPENVSX | openvsx |

Each destination requires the literal value `true`, a protected tag (`github.ref_protected`) and approval under the applicable environment rules. Configure tag rules for stable tags as well as the environment deployment filter. An environment filter alone does not protect the Git ref.

For Microsoft, bind the existing Tsingwaa publisher to this repository, `.github/workflows/publish.yml` and the `marketplace` environment through trusted publishing. For Open VSX, leave publishing off until the agreement, namespace, protected environment and trusted publishing setup are complete. Both jobs request short-lived OIDC tokens. Neither job provisions a publisher or stores a first-use token.
