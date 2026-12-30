# Code Signing Policy

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

## Scope

This policy applies to the official Windows offline installer releases of **DELTA 출제스튜디오 오프라인** published from the public GitHub repository wonsai/delta-listening-studio (claude/offline-windows branch).

- **Signed artifacts:** Official Windows installer (DELTA-Studio-Offline-Setup-<version>.exe) built via GitHub Actions.
- **Not signed:** Local developer builds, third-party upstream binaries/models, and AI model files (.gguf).

## Build and Signing Process

- All signed releases are built exclusively on GitHub-hosted runners using .github/workflows/offline-windows.yml.
- Signing requests are submitted to SignPath.io directly from GitHub Actions, which verifies repository and commit provenance.
- Private keys are stored in SignPath's Hardware Security Module (HSM) and are never accessible to maintainers.
- The update manifest (latest.json) is generated after signing so its byte size and SHA-256 checksum match the signed installer.

## Team Roles

- **Committers / Maintainers:** Repository owner (wonsai) and authorized collaborators (wonsanggo-ai).
- **Approvers:** Repository owner (wonsai), responsible for manually triggering release workflows and approving signing requests in SignPath.

## Privacy Policy

DELTA 출제스튜디오 오프라인 runs completely locally on the user's PC. It does not collect telemetry, analytics, or user data. Network access is used solely when the user checks for updates on GitHub Releases or explicitly downloads an AI model from Hugging Face.

## Verification

On Windows, right-click the downloaded installer, open **Properties → Digital Signatures**, and verify that the signer certificate is issued by **SignPath Foundation**, or run:

```powershell
Get-AuthenticodeSignature .\DELTA-Studio-Offline-Setup-<version>.exe | Format-List Status, SignerCertificate
```