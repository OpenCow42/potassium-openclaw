---
name: mail-handling
description: Read or manage Infomaniak mailbox content and drafts, organize folders and incoming mail with standard rules or named Sieve scripts, manage Mail Hosting aliases, or investigate delivery status using Potassium's native OpenClaw tools.
homepage: https://github.com/OpenCow42/potassium-openclaw
user-invocable: true
metadata: {"openclaw":{"requires":{"config":["plugins.entries.potassium.enabled"],"env":["INFOMANIAK_TOKEN"]},"primaryEnv":"INFOMANIAK_TOKEN"}}
---

# Mail Handling

Use `infomaniak_mail_application` for mailbox content. Use `infomaniak_workflow_run` for folder management, incoming mail organization, Mail Hosting aliases, and delivery diagnostics.

## Safety

- Do not invoke external binaries or shell commands for Mail API work.
- Never ask the user to paste an Infomaniak bearer token.
- Rely on `INFOMANIAK_TOKEN` or the configured `tokenEnvName`.
- Do not print token values in summaries, tool input echoes, scratch files, or error messages.
- Treat draft creation/update/delete/scheduling, send cancellation, and message moves as mutations.
- Modify Mail only when the user explicitly requested it.
- Do not expose full message bodies unless the user asked to read them; summarize sender, subject, date, folder, unread state, and relevant ids by default.

## Organize Folders and Incoming Mail

Enabled rules and Sieve scripts run on future deliveries at Infomaniak. Use `moveMessages` to file existing messages. Keep mailbox lists, rule details, and Sieve source private.

1. Use `infomaniak_workflow_list` and `infomaniak_workflow_describe` in the `mail` domain. Describe each requested action before running it. If `allowedOperations` is configured, it must include every ID in the action's `operationIds`, including preflight reads and the write even for a preview. A deny on any listed operation blocks the workflow. Report policy denials and stop that workflow.
2. Resolve one exact linked mailbox with `listUserMailboxes`. Use its `uuid` as `mailbox_uuid` for folder workflows, and `hosting_id` as `service_mail` plus the mailbox username as `mailbox` for standard rules and Sieve scripts. Resolve ambiguity before proceeding.
3. Before changing anything, state the intended effect and target. The plugin blocks mutations by default. A permitted mutation or preview needs `blockMutating: false` and top-level `confirm_mutating: true`. Use `input.dry_run: true` to run preflight without applying the change. Where the workflow requires `input.confirm: true`, including for a preview, set it only after the user explicitly approves the specific effect. Verify the resulting state after applying a change.

### Folders

Use `listFolders` and `getFolder` to resolve the current ID or exact full path. `createFolder` takes a leaf name and an optional parent ID or path. Use `if_not_exists: true` to reuse an exact existing folder. `renameFolder`, `moveFolder`, and `deleteFolder` require `input.confirm: true`. A move requires an existing parent, and deletion is limited to empty custom leaf folders. Refresh after mutations because folder IDs can change.

### Standard Rules

Use `listFilters` to inspect current order and check that `data.use_scripts` is `false` before writing. Use exact destination names from `listFilterFolders` for `move` or `copy`. Create rules disabled with `createFilter`, inspect them with `getFilter`, and enable only after reviewing conditions, actions, and execution order. Use `updateFilter` for partial edits. An included condition or action array replaces that list. `reorderFilters` requires every current rule name exactly once and `input.confirm: true`. Deletion and creating, updating, or enabling rules that forward or discard mail also require `input.confirm: true`.

### Named Sieve Scripts

Use `listSieveScripts` to check that `data.use_scripts` is `true` and `data.prevent_script` is `false` before writing. Sieve availability depends on the mailbox plan. Workflows cannot switch modes. Use `getSieveScript` or `exportSieveScript` for the exact named script's `data.content`. `createSieveScript` and `importSieveScript` take a nonblank source string in `input.content` and create disabled scripts. `updateSieveScript` replaces the source and preserves activation. Updating, enabling, and deleting require `input.confirm: true`. Check for another enabled script before attempting activation. A dry run checks preflight conditions. The server checks Sieve syntax on submission.

See the [Mail handling guide](../../docs/skills/mail-handling.md#organize-folders-and-incoming-mail) for native tool examples.

## Mail Hosting Aliases

With liquid-potassium 0.4.0 or later, use `infomaniak_workflow_describe` in the `mail` domain before calling `infomaniak_workflow_run`.

- Use `listMailboxAliases` with the numeric Mail Hosting service ID (`service_mail`) and the mailbox username (`mailbox`). Pass `search`, `page`, or `per_page` as needed.
- Use `createMailboxAlias` or `deleteMailboxAlias` with those inputs and the exact `alias`. Set `confirm_mutating=true` when the user explicitly requested the change and plugin policy permits it.

## Mail Hosting Delivery Diagnostics

Use this read-only workflow to investigate delivery status, delays, or failures. With liquid-potassium 0.5.0 or later, describe the requested action with `infomaniak_workflow_describe`, then run it in the `mail` domain.

1. Resolve the Mail Hosting service ID (`service_mail`) and mailbox username (`mailbox`). If only an address is known, use `infomaniak_mail_application` with `listUserMailboxes`, match the exact address, and take its numeric `hosting_id` as `service_mail`. Use the mailbox username when available, or take the part of the matched address before `@`. Ask for the target if the match is ambiguous or lacks the service ID.
2. Run `listDeliveryLogs` with that mailbox, explicit `direction` (`sent` or `received`), and a bounded range as Unix seconds in `start_at` and `end_at`. Use `page` and `per_page` if needed. The workflow checks log access before listing entries.
3. Run `getDeliveryLogStatus` for a matching entry. Use the same mailbox and direction, pass the entry's `id` as `message_id`, and pass its own Unix-second `date`. Keep the opaque ID exactly as returned. This action also checks log access.

These fixture values represent a received delivery-log entry.

```json
{"domain":"mail","action":"getDeliveryLogStatus","input":{"service_mail":41,"mailbox":"example","direction":"received","message_id":"log-entry-id","date":1700000000}}
```

Summarize the observed delivery status and any relevant status code. Report missing entries, denied access, and request errors separately from delivery outcomes. Keep opaque IDs, recipient lists, and raw log payloads out of summaries unless needed for the request.

## Mail Application Workflow

1. Resolve the mailbox UUID.
   - Use a user-provided mailbox UUID when available.
   - If the user names an email address or says "my mail", run action `listUserMailboxes`.
   - Choose an exact address match when possible; ask when multiple mailboxes could match.

2. Resolve folder ids.
   - Run action `listFolders` with `mailbox_uuid`.
   - Match folder names exactly before using fuzzy matches. Common targets include Inbox, Drafts, Sent, Trash, Archive, and Notes.
   - Do not silently move mail to a different folder than requested.

3. List threads or unread mail.
   - Run action `listThreads` with `mailbox_uuid` and `folder_id`.
   - For unread mail, set `filter` to `unseen`.
   - Set `thread_mode` to `off` when the user wants individual messages rather than conversation threads.

4. Read a specific message.
   - Use the `message_resource` returned by a thread or message listing.
   - Set `preferred_format` to `text` for readable summaries unless the user asked for HTML.

5. Move messages between folders only when explicitly requested.
   - Run action `moveMessages`.
   - The payload should include destination and message identifiers accepted by the Mail application API.
   - Set `confirm_mutating=true`.
   - Verify with `listThreads` in the destination folder when practical.

6. Create or update drafts only when explicitly requested.
   - Use actions `createDraft`, `updateDraft`, `deleteDraft`, `scheduleDraft`, `deleteSchedule`, or `cancelSend`.
   - Set `confirm_mutating=true`.
