---
name: public-cloud
description: Inspect Infomaniak Public Cloud inventory and plan Managed Kubernetes, Database Service, S3 Object Storage, or Media Converter use with Potassium's read-only OpenClaw workflows.
homepage: https://github.com/OpenCow42/potassium-openclaw
user-invocable: true
metadata: {"openclaw":{"requires":{"config":["plugins.entries.potassium.enabled"],"env":["INFOMANIAK_TOKEN"]},"primaryEnv":"INFOMANIAK_TOKEN"}}
---

# Public Cloud

Use `infomaniak_workflow_describe` to confirm availability and inputs, then `infomaniak_workflow_run` with domain `publicCloud`. These workflows require liquid-potassium 0.5.0 or later.

## Plan using service catalogs

| Goal | Workflow inputs |
| --- | --- |
| Find Kubernetes regions and versions | Call `listKubernetesRegions` and `listKubernetesVersions` directly. |
| Find availability zones within a Kubernetes region | Pick a region from `listKubernetesRegions`, then pass it as `region` to `listKubernetesAvailabilityZones`. |
| Find Database Service regions, engines, and versions | Call `listDatabaseRegions` and `listDatabaseEngines`. The latter returns engine names and their version lists. |
| Check S3 Object Storage availability and pricing | Call `listS3Regions` and `getS3Prices`. Set `currency` to `CHF` or `EUR` if requested. |
| Compare Media Converter packs | Call `listMediaConverterPacks`, then pass a returned pack ID as `pack_id` to `getMediaConverterPack` if details are needed. |

Confirm that the region is in the catalog before looking up its availability zones.

```json
{"domain":"publicCloud","action":"listKubernetesAvailabilityZones","input":{"region":"dc3-a"}}
```

## Inspect resources an account already has

1. Use the supplied `account_id` or obtain it with `account/listAccounts`. Ask which account to use if several match.
2. Run `listAccountProjects`, `listAccountObjectStorages`, or `listAccountMediaConverters` with that `account_id`. For a complete projects or Object Storage listing, start with `page: 1` and optionally set `per_page`. Read `page` and `pages` from the workflow's `result` envelope and request the next page while `page < pages`. For Media Converters, pass `account_id`.
3. For project details, use `getProject` with verified `public_cloud_id` and `public_cloud_project_id`. A populated project listing can supply the identifiers. When asked for services deployed inside a project, use `infomaniak_search` and `infomaniak_describe` to find the appropriate read-only inventory operation if no reviewed workflow covers it.

Use the catalog to report available configurations. Use the account inventory to report visible resources. If the inventory response is empty, report that the selected account returned no visible resources of that type. If access is blocked, report the access issue.
