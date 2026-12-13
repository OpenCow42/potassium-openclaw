---
name: kdrive-browsing
description: Find indexed files and folders, browse and paginate directories, or inspect file activity in Infomaniak kDrive using Potassium's read-only OpenClaw workflows.
homepage: https://github.com/OpenCow42/potassium-openclaw
user-invocable: true
metadata: {"openclaw":{"requires":{"config":["plugins.entries.potassium.enabled"],"env":["INFOMANIAK_TOKEN"]},"primaryEnv":"INFOMANIAK_TOKEN"}}
---

# kDrive Browsing

Use `infomaniak_workflow_describe` to check availability and inputs. Run reviewed actions through `infomaniak_workflow_run` with domain `kdrive`. Search and cursor support require liquid-potassium 0.5.0 or later.

## Choose a drive and action

- Use the supplied `drive_id` when available. Resolve a named drive with `listAccessibleDrives` and the relevant `account_id`. If needed, obtain account IDs with `account/listAccounts`. Ask which drive to use if several match.
- Use `searchFiles` to find indexed files and directories across the drive. Pass `drive_id` and `query`. Prefer search terms of at least three characters. Optional `limit` ranges from 5 to 1000. Use each result's `type` to distinguish files and directories when the user wants only one kind.
- Use `listDirectory` to list direct children of a known folder. Pass `drive_id` and the directory ID as `file_id`. Omitting `file_id` lists the root. Resolve a named folder with `resolveChildByName` when you know its parent. Pass the parent ID as `file_id` and the child name as `name`. Use `searchFiles` when the parent is unknown. If several folders match, use their parent context to identify the target or ask the user. When a search is empty, browse a known parent if that would help verify the result.
- Use `listFileActivities` for the history of a known file or directory. Pass `drive_id` and `file_id`. Use `listActivities` for drive-wide activity.

This example uses a fixture drive ID.

```json
{"domain":"kdrive","action":"searchFiles","input":{"drive_id":8,"query":"quarterly report","limit":10}}
```

## Continue a page

Read `data`, `has_more`, and `cursor` from the workflow's `result` envelope. When `has_more` is true and more results are needed, pass the returned `cursor` to the same action with the same drive, directory or query, and other inputs. Use only a cursor from that listing. Stop when you have enough results or `has_more` is false, even if a cursor is present.

Replace the fixture cursor with the cursor returned by the first `listDirectory` page.

```json
{"domain":"kdrive","action":"listDirectory","input":{"drive_id":8,"file_id":12,"limit":5,"cursor":"cursor-from-first-page"}}
```

Report only the requested matches. Say when you have shown a partial page or found no match in the checked scope.
