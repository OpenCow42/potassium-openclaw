# Liquid Potassium Integration

## Decision

Use `liquid-potassium` as a Node dependency pinned to the published npm package version:

```json
"liquid-potassium": "0.6.1"
```

The package is published at <https://www.npmjs.com/package/liquid-potassium/v/0.6.1>.

## Published Package Requirements

OpenClaw installs may run dependency installation with lifecycle scripts disabled. The published `liquid-potassium` package must therefore include built runtime output instead of relying on `prepare` or another install-time build.

Version `0.6.1` includes built runtime files for the OpenClaw entrypoints and kChat WebSocket helpers, so imports such as `liquid-potassium/openclaw/tools` work without install-time build scripts. The SDK and plugin declare OpenClaw as an optional peer. The plugin uses the host supplied by OpenClaw at runtime.

On Infomaniak Echo, the SDK sends a heartbeat after 10 idle seconds or sooner if the server advertises a shorter interval. Any incoming frame resets the timer. If no reply arrives within 5 seconds, the adapter reconnects. The Mattermost transport is unchanged.

It also includes the refreshed Infomaniak operation catalog, the kDrive v3 file-hash workflow, and the Mail Hosting v2 alias workflows.

The `infomaniak_workflow_run` tool can also search indexed kDrive files, continue directory listings with a cursor, inspect file activity and delivery-log status, and read Public Cloud service catalogs.

## OpenClaw Package Responsibilities

- Pin the exact npm package version.
- Register tools through the Node SDK.
- Keep skills aligned with registered tool names.
- Keep Infomaniak credentials in `INFOMANIAK_TOKEN` or the configured `tokenEnvName`; this adapter rejects direct bearer-token plugin config.
- Keep mutation tooling disabled by default through plugin config.
- Test package metadata and plugin registration without live Infomaniak API calls.

## Library Responsibilities

- Own API request construction and response handling.
- Own workflow action metadata and execution.
- Own discovery recipes and no-public-discovery explanations.
- Own Mail application route handling.
- Preserve raw upload request bodies and local `file_path` upload support.

## Upgrade Path

When `liquid-potassium` publishes a new version, update the exact dependency version and regenerate the lockfile only after validating the published package includes the runtime files needed by this adapter.
