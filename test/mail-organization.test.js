import assert from "node:assert/strict";
import { test } from "node:test";
import plugin from "../index.js";

const domain = "mail";
const createFilter = { domain, action: "createFilter" };
const createFilterOperationIds = [
  "Mail/ServicesListFilters",
  "get_1_mail_hostings_mail_hosting_id_mailboxes_mailbox_name_auth_folders",
  "Mail/ServicesAddAFilter",
];
const filterPreview = {
  ...createFilter,
  input: {
    service_mail: 41,
    mailbox: "example",
    dry_run: true,
    payload: {
      name: "File project mail",
      conditions: [{ property: "subject", operator: "contains", value: "Project" }],
      actions: [{ type: "move", value: "Projects" }],
    },
  },
  confirm_mutating: true,
};

function registerWorkflows(pluginConfig = {}) {
  const tools = new Map();
  plugin.register({
    pluginConfig: { allowedDomains: [domain], ...pluginConfig },
    registerTool(tool) {
      tools.set(tool.name, tool);
    },
  });

  return async (name, params) => {
    const result = await tools.get(`infomaniak_workflow_${name}`).execute("fixture", params);
    return result.details;
  };
}

function rejectNetwork() {
  assert.fail("The workflow must not make an HTTP request");
}

test("native workflow discovery describes folder, rule, and named Sieve actions", async (t) => {
  t.mock.method(globalThis, "fetch", rejectNetwork);
  const workflow = registerWorkflows();
  const { actions } = await workflow("list", { domain });
  const byName = new Map(actions.map((action) => [action.action, action]));
  for (const action of [
    "getFolder", "createFolder", "renameFolder", "moveFolder", "deleteFolder",
    "listFilterFolders", "listFilters", "getFilter", "createFilter", "updateFilter",
    "enableFilter", "disableFilter", "reorderFilters", "deleteFilter",
    "listSieveScripts", "getSieveScript", "exportSieveScript", "createSieveScript",
    "importSieveScript", "updateSieveScript", "enableSieveScript", "disableSieveScript", "deleteSieveScript",
  ]) {
    assert.equal(byName.get(action)?.domain, domain, action);
  }
  assert.equal(byName.get("getFolder").mutating, false);
  assert.equal(byName.get("exportSieveScript").mutating, false);
  assert.equal(byName.get("importSieveScript").mutating, true);

  const { action } = await workflow("describe", createFilter);
  assert.equal(action.mutating, true);
  assert.deepEqual(action.operationIds, createFilterOperationIds);
  assert.ok(action.input.some(({ name }) => name === "dry_run"));
});

test("native mutation policy requires an operator opt-in and top-level confirmation for previews", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", rejectNetwork);
  await assert.rejects(registerWorkflows()("run", filterPreview), /blocked by plugin config/);
  await assert.rejects(registerWorkflows({ blockMutating: false })("run", {
    ...filterPreview,
    input: { ...filterPreview.input, confirm: true },
    confirm_mutating: false,
  }), /requires confirm_mutating=true/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("native workflow policy applies to every required operation, including preflight reads", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", rejectNetwork);
  const blockedConfigs = [
    ...createFilterOperationIds.map((excludedId) => ({
      allowedOperations: createFilterOperationIds.filter((id) => id !== excludedId),
    })),
    { allowedOperations: createFilterOperationIds, deniedOperations: [createFilterOperationIds[1]] },
  ];
  for (const config of blockedConfigs) {
    const workflow = registerWorkflows({ blockMutating: false, ...config });
    const { actions } = await workflow("list", { domain });
    assert.ok(!actions.some(({ action }) => action === createFilter.action));
    await assert.rejects(workflow("describe", createFilter), /not allowed by plugin policy/);
    await assert.rejects(workflow("run", filterPreview), /not allowed by plugin policy/);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("an authorized filter preview makes only the two preflight reads", async (t) => {
  const tokenEnvName = "POTASSIUM_MAIL_ORGANIZATION_FIXTURE_TOKEN";
  const originalToken = process.env[tokenEnvName];
  process.env[tokenEnvName] = "fixture";
  t.after(() => {
    if (originalToken === undefined) delete process.env[tokenEnvName];
    else process.env[tokenEnvName] = originalToken;
  });

  const mailboxRoute = "/1/mail_hostings/41/mailboxes/example/auth";
  const responses = new Map([
    [`${mailboxRoute}/filters`, { use_scripts: false, prevent_script: false, filters: [], templates: [] }],
    [`${mailboxRoute}/folders`, { folders: [{ name: "Projects" }] }],
  ]);
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname;
    requests.push(path);
    assert.equal(request.method, "GET");
    assert.ok(responses.has(path), `Unexpected request ${path}`);
    return Response.json({ result: "success", data: responses.get(path) });
  });
  const workflow = registerWorkflows({
    tokenEnvName,
    baseUrl: "https://infomaniak.example",
    blockMutating: false,
    allowedOperations: createFilterOperationIds,
  });

  const { result } = await workflow("run", filterPreview);
  assert.deepEqual(result, {
    result: "dry_run",
    data: { ...filterPreview.input.payload, is_enabled: false, has_all_of: true },
  });
  assert.deepEqual(requests, [`${mailboxRoute}/filters`, `${mailboxRoute}/folders`]);
});
