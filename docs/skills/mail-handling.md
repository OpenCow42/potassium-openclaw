# Mail Handling

The `mail-handling` skill documents safe Infomaniak Mail workflows through
Potassium's native tools. It covers mailbox content, drafts, folders, standard
server-side rules, named Sieve scripts, and Mail Hosting aliases.

The executable skill instructions live in
[`skills/mail-handling/SKILL.md`](../../skills/mail-handling/SKILL.md).

## Capabilities

- List user mailboxes.
- Resolve mailbox UUIDs from exact addresses.
- List, create, rename, move, or delete eligible Mail folders.
- Organize future deliveries with standard rules or named Sieve scripts.
- List threads or individual messages.
- Read a specific message body.
- Move messages between folders.
- Create, update, delete, schedule, or cancel drafts when mutation is allowed.

## Safety Model

Mail often contains private personal or business information. Agents using this
skill should:

- rely on `INFOMANIAK_TOKEN` or the configured `tokenEnvName`;
- never ask the user to paste an Infomaniak bearer token;
- avoid printing token values in summaries, tool echoes, scratch files, or
  errors;
- avoid shell commands or external binaries for Mail API work;
- summarize message metadata by default rather than dumping full message bodies.

Treat draft creation, draft updates, draft deletion, scheduling, send
cancellation, and message moves as mutations. Run them only when the user
explicitly requested the action, and set `confirm_mutating=true` when mutation is
allowed.

## Workflow

1. Resolve the mailbox UUID.

   Use a user-provided mailbox UUID when available. If the user names an email
   address or says "my mail", run `listUserMailboxes`. Choose an exact address
   match when possible and ask when multiple mailboxes could match.

2. Resolve folder IDs.

   Run `listFolders` with `mailbox_uuid`. Match folder names exactly before
   using fuzzy matches. Common targets include Inbox, Drafts, Sent, Trash,
   Archive, and Notes.

3. List threads or unread mail.

   Run `listThreads` with `mailbox_uuid` and `folder_id`. For unread mail, set
   `filter` to `unseen`. Set `thread_mode` to `off` when the user wants
   individual messages rather than conversation threads.

4. Read a specific message.

   Use the `message_resource` returned by a thread or message listing. Set
   `preferred_format` to `text` for readable summaries unless the user asks for
   HTML.

5. Move messages only when explicitly requested.

   Run `moveMessages` with the destination and message identifiers accepted by
   the Mail application API. Set `confirm_mutating=true`. Verify with
   `listThreads` in the destination folder when practical.

6. Draft actions only when explicitly requested.

   Use `createDraft`, `updateDraft`, `deleteDraft`, `scheduleDraft`,
   `deleteSchedule`, or `cancelSend`. Set `confirm_mutating=true`.

## Mail Hosting Aliases

With liquid-potassium 0.4.0 or later, use `infomaniak_workflow_describe` and `infomaniak_workflow_run` with domain `mail`.

- `listMailboxAliases` reads alias addresses and statuses from the Mail Hosting v2 route. Supply the numeric service ID as `service_mail` and the mailbox username as `mailbox`. Optional inputs are `search`, `page`, and `per_page`.
- `createMailboxAlias` and `deleteMailboxAlias` also require the exact `alias`. Each call affects one alias and requires plugin permission and `confirm_mutating=true`.

## Organize Folders and Incoming Mail

Use `infomaniak_workflow_list` and `infomaniak_workflow_describe` with domain `mail`, then run each action through `infomaniak_workflow_run`. The examples use fictional mailbox values. Resolve one exact linked address with `listUserMailboxes`. Folder workflows use its `uuid` as `mailbox_uuid`. Rules and Sieve use its numeric `hosting_id` as `service_mail` and its mailbox username as `mailbox`.

Describe every workflow you plan to use. When `allowedOperations` is configured, it must include all the action's `operationIds`, including preflight reads and writes. A matching `deniedOperations` entry blocks the whole workflow. An authorized operator must set `blockMutating: false` to allow a mutation or its preview. Both require top-level `confirm_mutating: true`. For workflows with a second confirmation, use `input.confirm: true` only after the user approves the specific effect. Apply a change only if the user requested it, then refresh the relevant listing to verify. If policy blocks a workflow, report it and stop.

### Prepare a destination folder

Run `listFolders` first. The following preview checks whether a custom folder named Projects can be created under an existing folder named Archive. Use the actual parent's current ID or exact full path. Once authorized to create it, run the same request without `dry_run` and verify it with `getFolder`. Inspect `result.result` for `already_exists` when reusing an existing folder. Use the returned ID or refresh the hierarchy before more changes because IDs can change.

```json
{
  "domain": "mail",
  "action": "createFolder",
  "input": {
    "mailbox_uuid": "replace-with-mailbox-uuid",
    "parent_path": "Archive",
    "name": "Projects",
    "if_not_exists": true,
    "dry_run": true
  },
  "confirm_mutating": true
}
```

`renameFolder`, `moveFolder`, and `deleteFolder` need `input.confirm: true`. Move requires an existing parent. Delete is limited to empty custom leaf folders. Use `moveMessages` for existing messages.

### File incoming project mail

Run `listFilters` and check `data.use_scripts` is `false`. Run `listFilterFolders` and use the exact full name returned for the destination. This example previews a rule that moves incoming mail only when both conditions match. Review the preview, create the disabled rule by removing `dry_run`, then inspect it with `getFilter`. Once the user authorizes activation, run `enableFilter` with the exact rule `name`, then use `listFilters` to verify activation and order. The enabled rule runs on future messages at Infomaniak.

```json
{
  "domain": "mail",
  "action": "createFilter",
  "input": {
    "service_mail": 41,
    "mailbox": "example",
    "dry_run": true,
    "payload": {
      "name": "File project mail",
      "is_enabled": false,
      "has_all_of": true,
      "conditions": [
        { "property": "from", "operator": "is", "value": "updates@example.org" },
        { "property": "subject", "operator": "contains", "value": "Project" }
      ],
      "actions": [{ "type": "move", "value": "Archive/Projects" }]
    }
  },
  "confirm_mutating": true
}
```

`updateFilter` preserves omitted fields. A supplied conditions or actions array replaces the entire list. `reorderFilters` requires every current rule name exactly once and `input.confirm: true`. Rule deletion and creating, updating, or enabling rules with forwarding or discard also require `input.confirm: true`.

### Inspect and import a named Sieve script

Use a separate eligible mailbox already in advanced mode, with `data.use_scripts` equal to `true` and `data.prevent_script` equal to `false` in `listSieveScripts`. Workflows cannot change these settings. Use `exportSieveScript` with an exact name to retrieve `data.content`, or supply user-provided Sieve source as a nonblank string. The tools exchange strings. The following preview uses fictional source and an unused name. Review the preview, import the disabled script by removing `dry_run`, and inspect it with `getSieveScript`. Keep source out of summaries unless the user asks for it.

```json
{
  "domain": "mail",
  "action": "importSieveScript",
  "input": {
    "service_mail": 42,
    "mailbox": "advanced-example",
    "name": "Weekly digest",
    "content": "if header :is \"Subject\" \"Weekly digest\" { stop; }",
    "dry_run": true
  },
  "confirm_mutating": true
}
```

Infomaniak checks syntax on submission. A preview checks mode, access, and name availability. Before activating, use `listSieveScripts` to check whether another script is enabled and obtain explicit approval for the intended script's effect. Use `input.confirm: true` for `enableSieveScript`, `updateSieveScript`, or `deleteSieveScript`. An update keeps the existing activation state. Use `disableSieveScript` to stop future execution and refresh the list after changes.

## Result Summary

For mailbox and folder discovery, summarize exact mailbox addresses, mailbox
UUIDs, folder names, and folder IDs.

For unread or thread listings, summarize sender, subject, date, folder, unread
state, and relevant IDs. Avoid full message bodies unless the user asked to read
the message.

For draft or move actions, summarize what changed and any verification result.

## Troubleshooting

- If no exact mailbox address matches, ask the user to choose a mailbox.
- If a folder target is ambiguous, ask for the folder ID or exact folder name.
- Do not silently move messages to a different folder than requested.
- If plugin policy blocks a mutation, report the policy block and do not try a
  lower-level workaround.
- If the user asks for raw message content, prefer text format first unless HTML
  is required.

## Related Docs

- [Potassium Skill](potassium.md)
- [Architecture](../architecture.md)
- [Liquid Potassium Integration](../liquid-potassium-integration.md)
