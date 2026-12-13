import { readdir, readFile, stat } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, relative } from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildChannelInboundEventContext } from "openclaw/plugin-sdk/channel-inbound";
import { createTypingCallbacks } from "openclaw/plugin-sdk/channel-outbound";

const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
const expectedToolNames = [
  "infomaniak_domains",
  "infomaniak_search",
  "infomaniak_describe",
  "infomaniak_discover",
  "infomaniak_mail_application",
  "infomaniak_workflow_list",
  "infomaniak_workflow_describe",
  "infomaniak_workflow_run",
  "infomaniak_call",
];
const expectedChannelIds = ["kchat"];
const websocketFixtureToken = "fixture";
const tinyPngBuffer = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
  "base64",
);
const dangerousRuntimeImports = [
  ["node:child", "_process"].join(""),
  ["child", "_process"].join(""),
  "node:worker_threads",
  "worker_threads",
];
const packagedKchatLeakPatterns = [
  { label: "workspace-specific known-values note", pattern: /known non-secret example values|this workspace/i },
  { label: "concrete UUID example", pattern: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i },
];
const allowedKchatExampleHosts = new Set(["example-team", "websocket"]);

test("package declares a native OpenClaw plugin backed by the published liquid-potassium package", async () => {
  const packageJson = JSON.parse(await readFile(join(repositoryRoot, "package.json"), "utf8"));
  const packageLock = JSON.parse(await readFile(join(repositoryRoot, "package-lock.json"), "utf8"));
  const nativeManifest = JSON.parse(await readFile(join(repositoryRoot, "openclaw.plugin.json"), "utf8"));
  const codexManifest = JSON.parse(await readFile(join(repositoryRoot, ".codex-plugin", "plugin.json"), "utf8"));
  const packageDescription =
    "Native OpenClaw tools and skills for Infomaniak kDrive, Mail, kChat, URL shortener, and discovery workflows.";

  assert.equal(packageJson.private, undefined, "public bundle must not be marked private");
  assert.equal(packageJson.name, "@opencow42/potassium-openclaw");
  assert.equal(packageLock.name, packageJson.name);
  assert.equal(packageLock.packages?.[""]?.name, packageJson.name);
  assert.equal(packageJson.version, "0.6.3");
  assert.equal(packageLock.version, packageJson.version);
  assert.equal(packageLock.packages?.[""]?.version, packageJson.version);
  assert.equal(packageJson.description, packageDescription);
  assert.equal(packageJson.license, "Apache-2.0");
  assert.equal(packageJson.homepage, "https://opencow42.github.io/potassium-openclaw/");
  assert.deepEqual(packageJson.repository, {
    type: "git",
    url: "git+https://github.com/OpenCow42/potassium-openclaw.git",
  });
  assert.deepEqual(packageJson.bugs, {
    url: "https://github.com/OpenCow42/potassium-openclaw/issues",
  });
  assert.equal(packageJson.publishConfig?.access, "public");
  assert.deepEqual(packageJson.files, [".codex-plugin", "openclaw.plugin.json", "index.js", "README.md", "LICENSE", "SECURITY.md", "docs", "skills"]);
  assert.deepEqual(packageJson.openclaw?.extensions, ["./index.js"]);
  assert.equal(packageJson.openclaw?.compat?.pluginApi, ">=2026.6.6");
  assert.equal(packageJson.openclaw?.compat?.minGatewayVersion, "2026.6.6");
  assert.equal(packageJson.openclaw?.install?.clawhubSpec, packageJson.name);
  assert.equal(packageJson.openclaw?.install?.npmSpec, packageJson.name);
  assert.equal(packageJson.openclaw?.install?.defaultChoice, "clawhub");
  assert.equal(packageJson.openclaw?.install?.minHostVersion, ">=2026.6.6");
  const sdkVersion = packageJson.dependencies?.["liquid-potassium"];
  assert.equal(sdkVersion, "0.5.1");
  assert.equal(packageLock.packages?.[""]?.dependencies?.["liquid-potassium"], sdkVersion);
  assert.equal(packageLock.packages?.["node_modules/liquid-potassium"]?.version, sdkVersion);
  assert.equal(packageJson.peerDependencies?.openclaw, ">=2026.6.6");
  assert.equal(packageJson.peerDependenciesMeta?.openclaw?.optional, true);
  assert.equal(packageLock.packages?.[""]?.peerDependenciesMeta?.openclaw?.optional, true);

  assert.equal(nativeManifest.id, "potassium");
  assert.equal(nativeManifest.version, packageJson.version);
  assert.equal(nativeManifest.name, "Potassium");
  assert.equal(nativeManifest.description, "Native Infomaniak tools, skills, and kChat channel support for OpenClaw.");
  assert.deepEqual(nativeManifest.skills, ["./skills"]);
  assert.deepEqual(nativeManifest.channels, expectedChannelIds);
  assert.deepEqual(nativeManifest.channelEnvVars?.kchat, ["INFOMANIAK_TOKEN", "INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN"]);
  assert.deepEqual(nativeManifest.contracts?.tools, expectedToolNames);
  assert.equal("token" in nativeManifest.configSchema?.properties, false);
  assert.equal(nativeManifest.configSchema?.properties?.tokenEnvName?.default, "INFOMANIAK_TOKEN");
  assert.equal(nativeManifest.configSchema?.properties?.blockMutating?.default, true);
  assert.deepEqual(nativeManifest.setup?.providers?.[0]?.envVars, ["INFOMANIAK_TOKEN"]);
  assert.equal(nativeManifest.channelConfigs?.kchat?.label, "Infomaniak kChat");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.additionalProperties, false);
  assert.equal("token" in nativeManifest.channelConfigs?.kchat?.schema?.properties, false);
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.tokenEnvName?.default, "INFOMANIAK_TOKEN");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.teamName?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.apiBaseUrl?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.defaultChannel?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.setOnline?.type, "boolean");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.typingIndicator?.default, true);
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.setOnlineOnReplyStart?.type, "boolean");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.receiveMode?.default, "webhook");
  assert.deepEqual(nativeManifest.channelConfigs?.kchat?.schema?.properties?.responseMode?.enum, ["mentions", "explicit_mentions", "all"]);
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.responseMode?.default, "mentions");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.mentionAliases?.items?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.ignoreSelfMessages?.type, "boolean");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketProtocol?.default, "infomaniak-echo");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.webhookPath?.default, "/channels/kchat/webhook");
  assert.equal(
    nativeManifest.channelConfigs?.kchat?.schema?.properties?.outgoingWebhookTokenEnvName?.default,
    "INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN",
  );
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.ignoredUserIds?.items?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.ignoredUserNames?.items?.type, "string");
  assert.deepEqual(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketChannelScope?.enum, ["all", "selected"]);
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketChannelScope?.default, "selected");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketUrl?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketHost?.default, "websocket.kchat.infomaniak.com");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketAppKey?.default, "kchat-key");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketAuthEndpoint?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketSubscriptions?.items?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketTeamId?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketTeamUserId?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketChannelIds?.items?.type, "string");
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketDedupeWindowMs?.default, 120000);
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketDedupeMaxEntries?.default, 10000);
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketDispatchConcurrency?.default, 1);
  assert.equal(nativeManifest.channelConfigs?.kchat?.schema?.properties?.websocketDispatchQueueSize?.default, 100);

  assert.equal(codexManifest.name, "potassium");
  assert.equal(codexManifest.version, packageJson.version);
  assert.equal(codexManifest.description, packageDescription);
  assert.equal(codexManifest.license, "Apache-2.0");
  assert.equal(codexManifest.repository, "https://github.com/OpenCow42/potassium-openclaw");
  assert.equal(codexManifest.author?.name, "OpenCow");
  assert.equal(codexManifest.skills, "./skills/");
  assert.equal(codexManifest.interface?.displayName, "Potassium");
  assert.equal(codexManifest.interface?.shortDescription, "Use Infomaniak kDrive, Mail, kChat, and URL tools in OpenClaw.");
});

test("shipped kChat docs avoid install-specific examples", async () => {
  const packageJson = JSON.parse(await readFile(join(repositoryRoot, "package.json"), "utf8"));
  const files = await listPackagedTextFiles(packageJson.files);

  for (const file of files) {
    const source = await readFile(file, "utf8");
    for (const { label, pattern } of packagedKchatLeakPatterns) {
      assert.equal(pattern.test(source), false, `${relative(repositoryRoot, file)} must not include ${label}`);
    }

    for (const match of source.matchAll(/\b([a-z0-9-]+)[.]kchat[.]infomaniak[.]com\b/gi)) {
      assert.equal(
        allowedKchatExampleHosts.has(match[1]),
        true,
        `${relative(repositoryRoot, file)} must not include concrete kChat host ${match[0]}`,
      );
    }
  }
});

test("runtime entry registers exactly the manifest tool contracts", async () => {
  const pluginModule = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const plugin = pluginModule.default;
  const registeredTools = [];
  const registeredChannels = [];
  const registeredRoutes = [];

  assert.equal("token" in pluginModule.PotassiumPluginConfigJsonSchema.properties, false);
  assert.equal("token" in pluginModule.PotassiumKchatChannelConfigJsonSchema.properties, false);
  assert.deepEqual(pluginModule.PotassiumKchatChannelConfigJsonSchema.properties.responseMode.enum, ["mentions", "explicit_mentions", "all"]);
  assert.equal(pluginModule.PotassiumKchatChannelConfigJsonSchema.properties.responseMode.default, "mentions");
  assert.equal(pluginModule.PotassiumKchatChannelConfigJsonSchema.properties.mentionAliases.items.type, "string");
  assert.equal(pluginModule.PotassiumKchatChannelConfigJsonSchema.properties.ignoreSelfMessages.type, "boolean");

  plugin.register({
    pluginConfig: { allowedDomains: ["kdrive"], tokenEnvName: "INFOMANIAK_TOKEN" },
    config: { channels: { kchat: { enabled: true } } },
    registerChannel(channel) {
      registeredChannels.push(channel);
    },
    registerHttpRoute(route) {
      registeredRoutes.push(route);
    },
    registerTool(tool) {
      registeredTools.push(tool);
    },
  });

  assert.equal(plugin.id, "potassium");
  assert.equal(plugin.name, "Potassium");
  assert.deepEqual(registeredTools.map((tool) => tool.name), expectedToolNames);
  assert.ok(registeredTools.every((tool) => tool.label && tool.description && tool.parameters));
  assert.deepEqual(registeredChannels.map(({ plugin: channelPlugin }) => channelPlugin.id), expectedChannelIds);

  const [kchatChannel] = registeredChannels.map(({ plugin: channelPlugin }) => channelPlugin);
  assert.equal(kchatChannel.meta.label, "Infomaniak kChat");
  assert.deepEqual(kchatChannel.capabilities.chatTypes, ["direct", "group", "channel", "thread"]);
  assert.equal(kchatChannel.message?.id, "kchat");
  assert.equal(kchatChannel.message?.send?.text instanceof Function, true);
  assert.equal(kchatChannel.message?.send?.media instanceof Function, true);
  assert.deepEqual(kchatChannel.message?.durableFinal?.capabilities, {
    media: true,
    text: true,
    replyTo: true,
    thread: true,
  });
  assert.equal(kchatChannel.actions?.describeMessageTool instanceof Function, true);
  assert.deepEqual(kchatChannel.actions.describeMessageTool({ cfg: { channels: { kchat: { enabled: true } } } }), {
    actions: ["send"],
  });
  assert.equal(kchatChannel.actions.describeMessageTool({ cfg: { channels: { kchat: { enabled: false } } } }), null);
  assert.equal(kchatChannel.actions?.prepareSendPayload instanceof Function, true);
  assert.equal(kchatChannel.threading?.buildToolContext instanceof Function, true);
  assert.equal(kchatChannel.threading?.resolveAutoThreadId instanceof Function, true);
  assert.equal(kchatChannel.messaging?.targetResolver?.resolveTarget instanceof Function, true);
  assert.equal(kchatChannel.outbound?.deliveryMode, "direct");
  assert.equal(kchatChannel.outbound?.sendText instanceof Function, true);
  assert.equal(kchatChannel.outbound?.sendMedia instanceof Function, true);
  assert.equal(kchatChannel.gateway?.startAccount instanceof Function, true);
  assert.equal(kchatChannel.config.hasConfiguredState({ cfg: {}, env: { INFOMANIAK_TOKEN: "placeholder" } }), true);
  assert.equal(kchatChannel.config.hasConfiguredState({ cfg: {}, env: {} }), false);
  assert.deepEqual(
    kchatChannel.setup.applyAccountConfig({
      cfg: {},
      input: {
        responseMode: "all",
        mentionAliases: ["@PotassiumBot", "  Helper Desk  "],
        ignoreSelfMessages: true,
      },
    }).channels.kchat,
    {
      enabled: true,
      responseMode: "all",
      mentionAliases: ["@PotassiumBot", "Helper Desk"],
      ignoreSelfMessages: true,
    },
  );
  assert.deepEqual(
    registeredRoutes.map((route) => ({ path: route.path, auth: route.auth, match: route.match })),
    [{ path: "/channels/kchat/webhook", auth: "plugin", match: "exact" }],
  );
  assert.equal(registeredRoutes[0]?.handler instanceof Function, true);
});

test("runtime entry skips the webhook route when kChat receiveMode is websocket", async () => {
  const plugin = (await import(pathToFileURL(join(repositoryRoot, "index.js")).href)).default;
  const registeredRoutes = [];

  plugin.register({
    pluginConfig: { allowedDomains: ["kchat"], tokenEnvName: "INFOMANIAK_TOKEN" },
    config: { channels: { kchat: { enabled: true, receiveMode: "websocket" } } },
    registerChannel() {},
    registerHttpRoute(route) {
      registeredRoutes.push(route);
    },
    registerTool() {},
  });

  assert.deepEqual(registeredRoutes, []);
});

test("kChat outbound sends directly to id: destinations without channel lookup", async () => {
  const { createPotassiumKchatMessageAdapter } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const calls = [];
  const client = {
    kchat: {
      async getchannelbynameforteamname(request) {
        calls.push(["lookup", request]);
        throw new Error("id: destinations must not resolve channel names");
      },
      async createpost(request) {
        calls.push(["createpost", request]);
        return { id: "post-123", channel_id: "channel-123", create_at: 1710000000000 };
      },
    },
  };
  const adapter = createPotassiumKchatMessageAdapter({ client });

  const result = await adapter.send.text({
    cfg: { channels: { kchat: { teamName: "main-team" } } },
    to: "id:channel-123",
    text: "hello from tests",
    replyToId: "root-from-reply",
  });

  assert.deepEqual(calls, [
    [
      "createpost",
      {
        body: {
          channel_id: "channel-123",
          message: "hello from tests",
          root_id: "root-from-reply",
        },
      },
    ],
  ]);
  assert.equal(result.messageId, "post-123");
  assert.equal(result.receipt.primaryPlatformMessageId, "post-123");
  assert.equal(result.receipt.replyToId, "root-from-reply");
  assert.deepEqual(result.providerResult, { id: "post-123", channel_id: "channel-123", create_at: 1710000000000 });
});

test("kChat outbound resolves #channel destinations before creating posts", async () => {
  const { createPotassiumKchatMessageAdapter } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const calls = [];
  const client = {
    kchat: {
      async getchannelbynameforteamname(request) {
        calls.push(["lookup", request]);
        return { id: "alerts-channel-id", name: "alerts" };
      },
      async createpost(request) {
        calls.push(["createpost", request]);
        return { id: "post-456", channel_id: "alerts-channel-id" };
      },
    },
  };
  const adapter = createPotassiumKchatMessageAdapter({ client });

  const result = await adapter.send.text({
    cfg: { channels: { kchat: { teamName: "main-team", setOnline: false } } },
    to: "#alerts",
    text: "threaded update",
    threadId: "thread-root",
    replyToId: "reply-ignored-when-thread-exists",
  });

  assert.deepEqual(calls, [
    [
      "lookup",
      {
        path: {
          team_name: "main-team",
          channel_name: "alerts",
        },
      },
    ],
    [
      "createpost",
      {
        body: {
          channel_id: "alerts-channel-id",
          message: "threaded update",
          root_id: "thread-root",
        },
        query: {
          set_online: false,
        },
      },
    ],
  ]);
  assert.equal(result.messageId, "post-456");
  assert.equal(result.receipt.threadId, "thread-root");
  assert.equal(result.receipt.replyToId, "reply-ignored-when-thread-exists");
});

test("kChat outbound uploads media before creating posts with file_ids", async () => {
  const { createPotassiumKchatMessageAdapter } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const calls = [];
  const client = {
    kchat: {
      async uploadfile(request) {
        calls.push(["uploadfile", request]);
        return { file_infos: [{ id: "file-123" }] };
      },
      async createpost(request) {
        calls.push(["createpost", request]);
        return { id: "post-with-media", channel_id: "channel-123", create_at: 1710000000000 };
      },
    },
  };
  const adapter = createPotassiumKchatMessageAdapter({ client });

  const result = await adapter.send.media({
    cfg: { channels: { kchat: { teamName: "main-team", setOnline: false } } },
    to: "id:channel-123",
    text: "generated image",
    mediaUrl: "/tmp/openclaw-kchat/outbound-image.png",
    mediaLocalRoots: ["/tmp/openclaw-kchat"],
    async mediaReadFile(filePath) {
      assert.equal(filePath, "/tmp/openclaw-kchat/outbound-image.png");
      return tinyPngBuffer;
    },
    threadId: "root-post",
    replyToId: "ignored-when-thread-exists",
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0][0], "uploadfile");
  assert.equal(calls[0][1].body instanceof FormData, true);
  assert.equal(calls[0][1].body.get("channel_id"), "channel-123");
  const uploadedFiles = calls[0][1].body.getAll("files");
  assert.equal(uploadedFiles.length, 1);
  assert.equal(uploadedFiles[0].name, "outbound-image.png");
  assert.equal(uploadedFiles[0].type, "image/png");
  assert.equal(uploadedFiles[0].size > 0, true);
  assert.deepEqual(calls[1], [
    "createpost",
    {
      body: {
        channel_id: "channel-123",
        message: "generated image",
        file_ids: ["file-123"],
        root_id: "root-post",
      },
      query: {
        set_online: false,
      },
    },
  ]);
  assert.equal(result.messageId, "post-with-media");
  assert.equal(result.receipt.primaryPlatformMessageId, "post-with-media");
  assert.equal(result.receipt.threadId, "root-post");
  assert.equal(result.receipt.replyToId, "ignored-when-thread-exists");
  assert.deepEqual(result.providerResult, { id: "post-with-media", channel_id: "channel-123", create_at: 1710000000000 });
});

test("kChat message-tool sends inherit the current thread when #channel resolves to the same native channel", async () => {
  const { createPotassiumKchatMessageAdapter, potassiumKchatChannelPlugin } = await import(
    pathToFileURL(join(repositoryRoot, "index.js")).href
  );
  const tokenEnvName = "POTASSIUM_TEST_INFOMANIAK_TOKEN";
  const originalToken = process.env[tokenEnvName];
  const originalFetch = globalThis.fetch;
  const targetRequests = [];
  const sendCalls = [];

  process.env[tokenEnvName] = "placeholder-token";
  globalThis.fetch = async (url, init = {}) => {
    targetRequests.push({
      url: String(url),
      method: init.method ?? "GET",
    });
    return jsonResponse({ id: "native-support-channel-id", name: "support" });
  };

  try {
    const cfg = {
      channels: {
        kchat: {
          teamName: "main-team",
          tokenEnvName,
        },
      },
    };
    const toolContext = potassiumKchatChannelPlugin.threading.buildToolContext({
      context: {
        To: "id:native-support-channel-id",
        NativeChannelId: "native-support-channel-id",
        MessageThreadId: "root-post-123",
        CurrentMessageId: "reply-post-456",
      },
      hasRepliedRef: { value: false },
    });
    const resolvedTarget = await potassiumKchatChannelPlugin.messaging.targetResolver.resolveTarget({
      cfg,
      input: "#support",
      normalized: "#support",
      preferredKind: "channel",
    });
    const inheritedThreadId = potassiumKchatChannelPlugin.threading.resolveAutoThreadId({
      cfg,
      to: resolvedTarget.to,
      toolContext,
    });
    const adapter = createPotassiumKchatMessageAdapter({
      client: {
        kchat: {
          async getchannelbynameforteamname(request) {
            sendCalls.push(["lookup", request]);
            throw new Error("resolved id: targets must not lookup channel names during send");
          },
          async createpost(request) {
            sendCalls.push(["createpost", request]);
            return { id: "reply-post-789", channel_id: "native-support-channel-id" };
          },
        },
      },
    });
    const result = await adapter.send.text({
      cfg,
      to: resolvedTarget.to,
      text: "agent reply",
      threadId: inheritedThreadId,
      replyToId: inheritedThreadId,
    });

    assert.deepEqual(toolContext, {
      currentChannelId: "id:native-support-channel-id",
      currentThreadTs: "root-post-123",
      currentMessageId: "reply-post-456",
      hasRepliedRef: { value: false },
    });
    assert.deepEqual(resolvedTarget, {
      to: "id:native-support-channel-id",
      kind: "channel",
      display: "support",
      source: "directory",
    });
    assert.equal(inheritedThreadId, "root-post-123");
    assert.deepEqual(targetRequests, [
      {
        url: "https://main-team.kchat.infomaniak.com/api/v4/teams/name/main-team/channels/name/support",
        method: "GET",
      },
    ]);
    assert.deepEqual(sendCalls, [
      [
        "createpost",
        {
          body: {
            channel_id: "native-support-channel-id",
            message: "agent reply",
            root_id: "root-post-123",
          },
        },
      ],
    ]);
    assert.equal(result.messageId, "reply-post-789");
    assert.equal(result.receipt.threadId, "root-post-123");
    assert.equal(result.receipt.replyToId, "root-post-123");
    assert.equal(
      potassiumKchatChannelPlugin.actions.prepareSendPayload({
        ctx: { params: { threadId: inheritedThreadId }, toolContext },
        to: "id:native-support-channel-id",
        payload: { text: "agent reply" },
        threadId: inheritedThreadId,
      }),
      null,
    );
    assert.throws(
      () =>
        potassiumKchatChannelPlugin.actions.prepareSendPayload({
          ctx: { params: {}, toolContext },
          to: "id:native-support-channel-id",
          payload: { text: "agent reply" },
        }),
      /bound to a kChat thread/,
    );
    assert.equal(
      potassiumKchatChannelPlugin.actions.prepareSendPayload({
        ctx: { params: { topLevel: true }, toolContext },
        to: "id:native-support-channel-id",
        payload: { text: "agent reply" },
      }),
      null,
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) {
      delete process.env[tokenEnvName];
    } else {
      process.env[tokenEnvName] = originalToken;
    }
  }
});

test("kChat outbound works with the published liquid-potassium client shape", async () => {
  const { sendKchatText } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const tokenEnvName = "POTASSIUM_TEST_INFOMANIAK_TOKEN";
  const originalToken = process.env[tokenEnvName];
  const requests = [];

  process.env[tokenEnvName] = "placeholder-token";
  try {
    var result = await sendKchatText(
      {
        cfg: { channels: { kchat: { teamName: "main-team", tokenEnvName, setOnline: false } } },
        to: "#alerts",
        text: "published client shape",
      },
      {
        fetch: async (url, init) => {
          requests.push({
            url: String(url),
            method: init.method,
            body: init.body,
          });
          if (String(url).includes("/teams/name/main-team/channels/name/alerts")) {
            return jsonResponse({ id: "alerts-channel-id", name: "alerts" });
          }

          return jsonResponse({ id: "post-from-real-client-shape", channel_id: "alerts-channel-id" });
        },
      },
    );
  } finally {
    if (originalToken === undefined) {
      delete process.env[tokenEnvName];
    } else {
      process.env[tokenEnvName] = originalToken;
    }
  }

  assert.equal(requests.length, 2);
  assert.equal(requests[0].method, "GET");
  assert.equal(requests[0].url, "https://main-team.kchat.infomaniak.com/api/v4/teams/name/main-team/channels/name/alerts");
  assert.equal(requests[1].method, "POST");
  assert.equal(requests[1].url, "https://main-team.kchat.infomaniak.com/api/v4/posts?set_online=false");
  assert.deepEqual(JSON.parse(requests[1].body), {
    channel_id: "alerts-channel-id",
    message: "published client shape",
  });
  assert.equal(result.messageId, "post-from-real-client-shape");
});

test("kChat media outbound works with the published liquid-potassium client shape", async () => {
  const { sendKchatMedia } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const tokenEnvName = "POTASSIUM_TEST_INFOMANIAK_TOKEN";
  const originalToken = process.env[tokenEnvName];
  const requests = [];

  process.env[tokenEnvName] = "placeholder-token";
  try {
    var result = await sendKchatMedia(
      {
        cfg: { channels: { kchat: { teamName: "main-team", tokenEnvName, setOnline: false } } },
        to: "id:media-channel-id",
        text: "published media client shape",
        mediaUrl: "/tmp/openclaw-kchat/published-client-image.png",
        mediaLocalRoots: ["/tmp/openclaw-kchat"],
        async mediaReadFile(filePath) {
          assert.equal(filePath, "/tmp/openclaw-kchat/published-client-image.png");
          return tinyPngBuffer;
        },
        replyToId: "root-from-reply",
      },
      {
        fetch: async (url, init) => {
          requests.push({
            url: String(url),
            method: init.method,
            body: init.body,
          });
          if (String(url).endsWith("/api/v4/files")) {
            return jsonResponse({ file_infos: [{ id: "published-file-id" }] });
          }
          if (String(url).endsWith("/api/v4/posts?set_online=false")) {
            return jsonResponse({ id: "post-from-real-media-client-shape", channel_id: "media-channel-id" });
          }

          throw new Error(`unexpected fetch ${url}`);
        },
      },
    );
  } finally {
    if (originalToken === undefined) {
      delete process.env[tokenEnvName];
    } else {
      process.env[tokenEnvName] = originalToken;
    }
  }

  assert.equal(requests.length, 2);
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].url, "https://main-team.kchat.infomaniak.com/api/v4/files");
  assert.equal(requests[0].body instanceof FormData, true);
  assert.equal(requests[0].body.get("channel_id"), "media-channel-id");
  assert.equal(requests[0].body.getAll("files")[0].name, "published-client-image.png");
  assert.equal(requests[1].method, "POST");
  assert.equal(requests[1].url, "https://main-team.kchat.infomaniak.com/api/v4/posts?set_online=false");
  assert.deepEqual(JSON.parse(requests[1].body), {
    channel_id: "media-channel-id",
    message: "published media client shape",
    file_ids: ["published-file-id"],
    root_id: "root-from-reply",
  });
  assert.equal(result.messageId, "post-from-real-media-client-shape");
  assert.deepEqual(result.fileIds, ["published-file-id"]);
});

test("kChat legacy outbound sendMedia uploads media through the channel plugin", async () => {
  const { potassiumKchatChannelPlugin } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const tokenEnvName = "POTASSIUM_TEST_INFOMANIAK_TOKEN";
  const originalToken = process.env[tokenEnvName];
  const originalFetch = globalThis.fetch;
  const requests = [];

  process.env[tokenEnvName] = "placeholder-token";
  globalThis.fetch = async (url, init = {}) => {
    requests.push({
      url: String(url),
      method: init.method,
      body: init.body,
    });
    if (String(url).endsWith("/api/v4/files")) {
      return jsonResponse({ file_infos: [{ id: "legacy-file-id" }] });
    }
    if (String(url).endsWith("/api/v4/posts?set_online=false")) {
      return jsonResponse({ id: "legacy-media-post", channel_id: "legacy-media-channel" });
    }

    throw new Error(`unexpected fetch ${url}`);
  };

  try {
    var result = await potassiumKchatChannelPlugin.outbound.sendMedia({
      cfg: { channels: { kchat: { teamName: "main-team", tokenEnvName, setOnline: false } } },
      to: "id:legacy-media-channel",
      text: "legacy outbound media",
      mediaUrl: "/tmp/openclaw-kchat/legacy-outbound-image.png",
      mediaLocalRoots: ["/tmp/openclaw-kchat"],
      async mediaReadFile(filePath) {
        assert.equal(filePath, "/tmp/openclaw-kchat/legacy-outbound-image.png");
        return tinyPngBuffer;
      },
      threadId: "legacy-root-post",
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) {
      delete process.env[tokenEnvName];
    } else {
      process.env[tokenEnvName] = originalToken;
    }
  }

  assert.equal(requests.length, 2);
  assert.equal(requests[0].body instanceof FormData, true);
  assert.equal(requests[0].body.get("channel_id"), "legacy-media-channel");
  assert.equal(requests[0].body.getAll("files")[0].name, "legacy-outbound-image.png");
  assert.deepEqual(JSON.parse(requests[1].body), {
    channel_id: "legacy-media-channel",
    message: "legacy outbound media",
    file_ids: ["legacy-file-id"],
    root_id: "legacy-root-post",
  });
  assert.equal(result.messageId, "legacy-media-post");
  assert.equal(result.channelId, "legacy-media-channel");
  assert.deepEqual(result.meta.kchatFileIds, ["legacy-file-id"]);
  assert.equal(result.receipt.primaryPlatformMessageId, "legacy-media-post");
});

test("kChat inbound webhook dispatches valid JSON payloads through the channel runtime", async () => {
  const { createPotassiumKchatWebhookHandler } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const inboundRuns = [];
  const routeCalls = [];
  const contextCalls = [];
  const handler = createPotassiumKchatWebhookHandler({
    cfg: { channels: { kchat: { enabled: true } } },
    channelConfig: {},
    env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
    runtime: createKchatRuntimeStub({ inboundRuns, routeCalls, contextCalls }),
  });

  const response = await invokeWebhookHandler(handler, {
    contentType: "application/json",
    body: JSON.stringify({
      token: "expected-placeholder",
      channel_id: "channel-123",
      channel_name: "general",
      team_domain: "main",
      team_id: "team-123",
      post_id: "post-123",
      root_id: "root-123",
      user_id: "user-123",
      user_name: "alice",
      text: "hello from kChat",
      timestamp: "1710000000",
    }),
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { ok: true, status: "dispatched" });
  assert.equal(inboundRuns.length, 1);
  assert.equal(inboundRuns[0].channel, "kchat");
  assert.equal(inboundRuns[0].accountId, "default");
  assert.equal(inboundRuns[0].raw.token, "[redacted]");
  assert.equal(inboundRuns[0].raw.text, "hello from kChat");

  const input = inboundRuns[0].adapter.ingest();
  assert.deepEqual(input, {
    id: "post-123",
    timestamp: 1710000000000,
    rawText: "hello from kChat",
    textForAgent: "hello from kChat",
    textForCommands: "hello from kChat",
    raw: inboundRuns[0].raw,
  });

  const turn = await inboundRuns[0].adapter.resolveTurn(input);
  assert.equal(turn.channel, "kchat");
  assert.equal(turn.accountId, "default");
  assert.equal(turn.agentId, "agent-123");
  assert.equal(turn.routeSessionKey, "session-channel-123");
  assert.equal(turn.storePath, "/tmp/openclaw-test/agent-123");
  assert.equal(turn.ctxPayload.conversation.id, "channel-123");
  assert.equal(turn.ctxPayload.conversation.label, "main/general");
  assert.equal(turn.ctxPayload.conversation.threadId, "root-123");
  assert.equal(turn.ctxPayload.conversation.nativeChannelId, "channel-123");
  assert.equal(turn.ctxPayload.route.routeSessionKey, "session-channel-123");
  assert.equal(turn.ctxPayload.route.dispatchSessionKey, "session-channel-123:thread:root-123");
  assert.equal(turn.ctxPayload.route.parentSessionKey, "session-channel-123");
  assert.equal(turn.ctxPayload.reply.to, "id:channel-123");
  assert.equal(turn.ctxPayload.reply.messageThreadId, "root-123");
  assert.equal(turn.ctxPayload.reply.replyToId, "root-123");
  assert.equal(turn.ctxPayload.reply.nativeChannelId, "channel-123");
  assert.equal(turn.ctxPayload.reply.sourceReplyDeliveryMode, "thread");
  assert.equal(turn.ctxPayload.message.bodyForAgent, "hello from kChat");
  assert.deepEqual(turn.delivery.durable({ text: "agent reply" }, { kind: "final" }), {
    to: "id:channel-123",
    threadId: "root-123",
    replyToId: "root-123",
    requiredCapabilities: { text: true, replyTo: true, thread: true },
  });
  assert.deepEqual(turn.record.updateLastRoute, {
    sessionKey: "session-channel-123:thread:root-123",
    channel: "kchat",
    to: "id:channel-123",
    accountId: "default",
    threadId: "root-123",
  });
  assert.deepEqual(routeCalls[0].peer, { kind: "channel", id: "channel-123" });
  assert.equal(contextCalls.length, 1);
});

test("kChat inbound root posts reply in a thread under the original post", async () => {
  const { dispatchKchatInboundWebhookEvent, normalizeKchatOutgoingWebhookPayload } = await import(
    pathToFileURL(join(repositoryRoot, "index.js")).href
  );
  const inboundRuns = [];
  const routeCalls = [];
  const inbound = normalizeKchatOutgoingWebhookPayload({
    channel_id: "question-channel",
    channel_name: "questions",
    team_domain: "main",
    team_id: "team-123",
    post_id: "root-post-123",
    user_id: "user-123",
    user_name: "alice",
    text: "root question",
  });

  await dispatchKchatInboundWebhookEvent({
    cfg: { channels: { kchat: { defaultChannel: "id:wrong-default-channel", responseMode: "all" } } },
    channelConfig: { defaultChannel: "id:wrong-default-channel", responseMode: "all" },
    runtime: createKchatRuntimeStub({ inboundRuns, routeCalls, realContext: true }),
    inbound,
  });

  const turn = await inboundRuns[0].adapter.resolveTurn(inboundRuns[0].adapter.ingest());
  assert.equal(turn.ctxPayload.To, "id:question-channel");
  assert.equal(turn.ctxPayload.OriginatingTo, "id:question-channel");
  assert.equal(turn.ctxPayload.NativeChannelId, "question-channel");
  assert.equal(turn.ctxPayload.MessageThreadId, "root-post-123");
  assert.equal(turn.ctxPayload.ReplyToId, "root-post-123");
  assert.equal(turn.ctxPayload.SessionKey, "session-question-channel:thread:root-post-123");
  assert.equal(turn.ctxPayload.ParentSessionKey, "session-question-channel");
  assert.deepEqual(turn.delivery.durable({ text: "agent reply" }, { kind: "final" }), {
    to: "id:question-channel",
    threadId: "root-post-123",
    replyToId: "root-post-123",
    requiredCapabilities: { text: true, replyTo: true, thread: true },
  });
  assert.deepEqual(routeCalls[0].peer, { kind: "channel", id: "question-channel" });
});

test("kChat inbound replies publish typing and can set the user online", async () => {
  const { dispatchKchatInboundWebhookEvent, normalizeKchatOutgoingWebhookPayload } = await import(
    pathToFileURL(join(repositoryRoot, "index.js")).href
  );
  const inboundRuns = [];
  const calls = [];
  const client = {
    kchat: {
      async getuser(request) {
        calls.push(["getuser", request]);
        return { id: "bot-user-id" };
      },
      async updateuserstatus(request) {
        calls.push(["updateuserstatus", request]);
        return { user_id: "bot-user-id", status: "online" };
      },
      async publishusertyping(request) {
        calls.push(["publishusertyping", request]);
        return { status: "OK" };
      },
    },
  };
  const inbound = normalizeKchatOutgoingWebhookPayload({
    channel_id: "question-channel",
    post_id: "post-123",
    root_id: "root-123",
    user_id: "user-123",
    user_name: "alice",
    text: "threaded question",
  });

  await dispatchKchatInboundWebhookEvent({
    cfg: { channels: { kchat: { setOnlineOnReplyStart: true, responseMode: "all" } } },
    channelConfig: { setOnlineOnReplyStart: true, responseMode: "all" },
    runtime: createKchatRuntimeStub({ inboundRuns, realContext: true }),
    inbound,
    client,
  });

  const turn = await inboundRuns[0].adapter.resolveTurn(inboundRuns[0].adapter.ingest());
  assert.equal(typeof turn.replyPipeline?.typing?.start, "function");
  await turn.replyPipeline.typing.start();
  await turn.replyPipeline.typing.start();

  assert.deepEqual(calls, [
    [
      "getuser",
      {
        path: {
          user_id: "me",
        },
      },
    ],
    [
      "updateuserstatus",
      {
        path: {
          user_id: "bot-user-id",
        },
        body: {
          user_id: "bot-user-id",
          status: "online",
        },
      },
    ],
    [
      "publishusertyping",
      {
        path: {
          user_id: "bot-user-id",
        },
        body: {
          channel_id: "question-channel",
          parent_id: "root-123",
        },
      },
    ],
    [
      "publishusertyping",
      {
        path: {
          user_id: "bot-user-id",
        },
        body: {
          channel_id: "question-channel",
          parent_id: "root-123",
        },
      },
    ],
  ]);
});

test("kChat inbound typing can be disabled independently of online config", async () => {
  const { dispatchKchatInboundWebhookEvent, normalizeKchatOutgoingWebhookPayload } = await import(
    pathToFileURL(join(repositoryRoot, "index.js")).href
  );
  const inboundRuns = [];
  const client = {
    kchat: {
      async getuser() {
        throw new Error("typing disabled should not resolve users");
      },
      async updateuserstatus() {
        throw new Error("typing disabled should not set status");
      },
      async publishusertyping() {
        throw new Error("typing disabled should not publish typing");
      },
    },
  };
  const inbound = normalizeKchatOutgoingWebhookPayload({
    channel_id: "quiet-channel",
    post_id: "post-quiet",
    user_id: "user-123",
    user_name: "alice",
    text: "quiet please",
  });

  await dispatchKchatInboundWebhookEvent({
    cfg: { channels: { kchat: { typingIndicator: false, setOnlineOnReplyStart: true, responseMode: "all" } } },
    channelConfig: { typingIndicator: false, setOnlineOnReplyStart: true, responseMode: "all" },
    runtime: createKchatRuntimeStub({ inboundRuns, realContext: true }),
    inbound,
    client,
  });

  const turn = await inboundRuns[0].adapter.resolveTurn(inboundRuns[0].adapter.ingest());
  assert.equal(turn.replyPipeline, undefined);
});

test("kChat typing and status errors do not block final reply delivery", async () => {
  const { dispatchKchatInboundWebhookEvent, normalizeKchatOutgoingWebhookPayload } = await import(
    pathToFileURL(join(repositoryRoot, "index.js")).href
  );
  const inboundRuns = [];
  const calls = [];
  const warnings = [];
  const client = {
    kchat: {
      async getuser(request) {
        calls.push(["getuser", request]);
        return { id: "bot-user-id" };
      },
      async updateuserstatus(request) {
        calls.push(["updateuserstatus", request]);
        throw new Error("status rejected token=should-not-leak");
      },
      async publishusertyping(request) {
        calls.push(["publishusertyping", request]);
        throw new Error("typing rejected");
      },
      async createpost(request) {
        calls.push(["createpost", request]);
        return { id: "reply-post", channel_id: "reply-channel" };
      },
    },
  };
  const inbound = normalizeKchatOutgoingWebhookPayload({
    channel_id: "reply-channel",
    post_id: "root-post",
    user_id: "user-123",
    user_name: "alice",
    text: "answer me",
  });

  await dispatchKchatInboundWebhookEvent({
    cfg: { channels: { kchat: { setOnlineOnReplyStart: true, responseMode: "all" } } },
    channelConfig: { setOnlineOnReplyStart: true, responseMode: "all" },
    runtime: createKchatRuntimeStub({ inboundRuns, realContext: true }),
    inbound,
    client,
    log: {
      warn(message) {
        warnings.push(message);
      },
    },
  });

  const turn = await inboundRuns[0].adapter.resolveTurn(inboundRuns[0].adapter.ingest());
  const typingCallbacks = createTypingCallbacks({
    ...turn.replyPipeline.typing,
    keepaliveIntervalMs: 0,
  });
  await typingCallbacks.onReplyStart();
  await flushAsyncCallbacks();
  typingCallbacks.onCleanup?.();

  const delivery = await turn.delivery.deliver({ text: "agent reply" });
  assert.equal(delivery.visibleReplySent, true);
  assert.deepEqual(delivery.messageIds, ["reply-post"]);
  assert.equal(warnings.some((message) => message.includes("kChat typing status update failed")), true);
  assert.equal(warnings.some((message) => message.includes("kChat typing indicator failed")), true);
  assert.equal(warnings.some((message) => message.includes("should-not-leak")), false);
  assert.equal(calls.some(([name]) => name === "createpost"), true);
});

test("kChat inbound channel_id overrides configured defaultChannel for replies", async () => {
  const { dispatchKchatInboundWebhookEvent, normalizeKchatOutgoingWebhookPayload } = await import(
    pathToFileURL(join(repositoryRoot, "index.js")).href
  );
  const inboundRuns = [];
  const inbound = normalizeKchatOutgoingWebhookPayload({
    channel_id: "actual-inbound-channel",
    channel_name: "actual",
    team_domain: "main",
    post_id: "actual-post",
    user_name: "alice",
    text: "use this channel",
  });

  await dispatchKchatInboundWebhookEvent({
    cfg: { channels: { kchat: { defaultChannel: "id:configured-default-channel", responseMode: "all" } } },
    channelConfig: { defaultChannel: "id:configured-default-channel", responseMode: "all" },
    runtime: createKchatRuntimeStub({ inboundRuns, realContext: true }),
    inbound,
  });

  const turn = await inboundRuns[0].adapter.resolveTurn(inboundRuns[0].adapter.ingest());
  assert.equal(turn.ctxPayload.To, "id:actual-inbound-channel");
  assert.equal(turn.ctxPayload.OriginatingTo, "id:actual-inbound-channel");
  assert.equal(turn.ctxPayload.NativeChannelId, "actual-inbound-channel");
  assert.equal(turn.ctxPayload.MessageThreadId, "actual-post");
  assert.equal(turn.ctxPayload.ReplyToId, "actual-post");
  assert.equal(turn.delivery.durable({ text: "reply" }, { kind: "final" }).to, "id:actual-inbound-channel");
});

test("kChat inbound without channel_id fails safely instead of using defaultChannel", async () => {
  const {
    createPotassiumKchatWebhookHandler,
    dispatchKchatInboundWebhookEvent,
    normalizeKchatOutgoingWebhookPayload,
    sendKchatText,
  } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const inboundRuns = [];
  const routeCalls = [];
  const inbound = normalizeKchatOutgoingWebhookPayload({
    channel_name: "general",
    team_domain: "main",
    post_id: "post-without-channel-id",
    user_name: "alice",
    text: "ambiguous inbound",
  });

  await dispatchKchatInboundWebhookEvent({
    cfg: { channels: { kchat: { defaultChannel: "id:configured-default-channel", responseMode: "all" } } },
    channelConfig: { defaultChannel: "id:configured-default-channel", teamName: "main", responseMode: "all" },
    runtime: createKchatRuntimeStub({ inboundRuns, routeCalls }),
    inbound,
  });

  await assert.rejects(
    () => inboundRuns[0].adapter.resolveTurn(inboundRuns[0].adapter.ingest()),
    /did not include channel_id/,
  );
  assert.equal(routeCalls.length, 0);

  const handlerRuns = [];
  const handlerRouteCalls = [];
  const handlerRuntime = createKchatRuntimeStub({ inboundRuns: handlerRuns, routeCalls: handlerRouteCalls });
  handlerRuntime.channel.inbound.run = async (params) => {
    handlerRuns.push(params);
    await params.adapter.resolveTurn(params.adapter.ingest());
  };
  const handler = createPotassiumKchatWebhookHandler({
    cfg: { channels: { kchat: { defaultChannel: "id:configured-default-channel", responseMode: "all" } } },
    channelConfig: { defaultChannel: "id:configured-default-channel", teamName: "main", responseMode: "all" },
    env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
    runtime: handlerRuntime,
  });
  const response = await invokeWebhookHandler(handler, {
    contentType: "application/json",
    body: JSON.stringify({
      ["to" + "ken"]: "expected-placeholder",
      channel_name: "general",
      team_domain: "main",
      post_id: "post-without-channel-id",
      user_name: "alice",
      text: "ambiguous inbound",
    }),
  });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(JSON.parse(response.body), { ok: false, error: "missing_reply_channel" });
  assert.equal(handlerRouteCalls.length, 0);

  const calls = [];
  const result = await sendKchatText(
    {
      cfg: { channels: { kchat: { defaultChannel: "id:configured-default-channel" } } },
      text: "explicit outbound default",
    },
    {
      client: {
        kchat: {
          async createpost(request) {
            calls.push(request);
            return { id: "outbound-post", channel_id: "configured-default-channel" };
          },
        },
      },
    },
  );

  assert.equal(result.messageId, "outbound-post");
  assert.deepEqual(calls, [
    {
      body: {
        channel_id: "configured-default-channel",
        message: "explicit outbound default",
      },
    },
  ]);
});

test("kChat inbound webhook rejects invalid tokens without dispatching", async () => {
  const { createPotassiumKchatWebhookHandler } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const calls = [];
  const handler = createPotassiumKchatWebhookHandler({
    cfg: { channels: { kchat: { enabled: true, responseMode: "all" } } },
    channelConfig: { responseMode: "all" },
    env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
    runtime: {
      channel: {
        inbound: {
          async run(params) {
            calls.push(params);
          },
        },
      },
    },
  });

  const response = await invokeWebhookHandler(handler, {
    contentType: "application/json",
    body: JSON.stringify({
      token: "wrong-placeholder",
      channel_id: "channel-123",
      post_id: "post-123",
      user_id: "user-123",
      text: "hello from kChat",
    }),
  });

  assert.equal(response.statusCode, 401);
  assert.deepEqual(JSON.parse(response.body), { ok: false, error: "invalid_token" });
  assert.equal(calls.length, 0);
});

test("kChat inbound webhook redacts dispatch failure logs", async () => {
  const { createPotassiumKchatWebhookHandler } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const errors = [];
  const handler = createPotassiumKchatWebhookHandler({
    cfg: { channels: { kchat: { enabled: true, responseMode: "all" } } },
    channelConfig: { responseMode: "all" },
    env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
    runtime: {
      channel: {
        inbound: {
          async run() {
            throw new Error("dispatch failed token=secret-token Bearer secret-token");
          },
        },
      },
    },
    log: {
      error(message) {
        errors.push(message);
      },
    },
  });

  const response = await invokeWebhookHandler(handler, {
    contentType: "application/json",
    body: JSON.stringify({
      token: "expected-placeholder",
      channel_id: "channel-123",
      post_id: "post-123",
      user_id: "user-123",
      text: "hello from kChat",
    }),
  });

  assert.equal(response.statusCode, 500);
  assert.deepEqual(JSON.parse(response.body), { ok: false, error: "dispatch_failed" });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /token=\[redacted\]/);
  assert.match(errors[0], /Bearer \[redacted\]/);
  assert.equal(errors[0].includes("secret-token"), false);
});

test("kChat inbound webhook drops ignored users without dispatching", async () => {
  const { createPotassiumKchatWebhookHandler } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const calls = [];
  const handler = createPotassiumKchatWebhookHandler({
    cfg: { channels: { kchat: { ignoredUserIds: ["bot-user"] } } },
    channelConfig: { ignoredUserIds: ["bot-user"] },
    env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
    runtime: {
      channel: {
        inbound: {
          async run(params) {
            calls.push(params);
          },
        },
      },
    },
  });

  const response = await invokeWebhookHandler(handler, {
    contentType: "application/json",
    body: JSON.stringify({
      token: "expected-placeholder",
      channel_id: "channel-123",
      post_id: "post-123",
      user_id: "bot-user",
      user_name: "api-poster",
      text: "loop candidate",
    }),
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { ok: true, status: "dropped" });
  assert.equal(calls.length, 0);
});

test("kChat inbound webhook response gate handles addressed and unaddressed messages", async () => {
  const { createPotassiumKchatWebhookHandler } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const currentUserClient = {
    kchat: {
      async getuser() {
        return { id: "bot-user", username: "Potassium.Bot", name: "Potassium Bot" };
      },
    },
  };
  const createHandler = ({ channelConfig = {}, inboundRuns, client = currentUserClient }) =>
    createPotassiumKchatWebhookHandler({
      cfg: { channels: { kchat: channelConfig } },
      channelConfig,
      env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
      runtime: createKchatRuntimeStub({ inboundRuns }),
      client,
    });
  const createBody = (payload) =>
    JSON.stringify({
      token: "expected-placeholder",
      channel_id: "channel-123",
      post_id: payload.post_id ?? "post-123",
      user_id: "user-123",
      user_name: "alice",
      text: "general channel chatter",
      ...payload,
    });

  const notAddressedRuns = [];
  const notAddressedResponse = await invokeWebhookHandler(createHandler({ inboundRuns: notAddressedRuns }), {
    contentType: "application/json",
    body: createBody({ post_id: "post-not-addressed" }),
  });
  assert.equal(notAddressedResponse.statusCode, 200);
  assert.deepEqual(JSON.parse(notAddressedResponse.body), { ok: true, status: "dropped" });
  assert.equal(notAddressedRuns.length, 0);

  const mentionRuns = [];
  const mentionText = "hey @SupportBot please keep this exact text";
  const mentionResponse = await invokeWebhookHandler(
    createHandler({ channelConfig: { mentionAliases: ["SupportBot"] }, inboundRuns: mentionRuns }),
    {
      contentType: "application/json",
      body: createBody({ post_id: "post-mentioned", text: mentionText }),
    },
  );
  assert.equal(mentionResponse.statusCode, 200);
  assert.deepEqual(JSON.parse(mentionResponse.body), { ok: true, status: "dispatched" });
  assert.equal(mentionRuns.length, 1);
  assert.equal(mentionRuns[0].adapter.ingest().rawText, mentionText);

  const threadRuns = [];
  const threadResponse = await invokeWebhookHandler(createHandler({ inboundRuns: threadRuns }), {
    contentType: "application/json",
    body: createBody({ post_id: "post-thread", root_id: "root-thread", text: "thread continuation" }),
  });
  assert.equal(threadResponse.statusCode, 200);
  assert.deepEqual(JSON.parse(threadResponse.body), { ok: true, status: "dispatched" });
  assert.equal(threadRuns.length, 1);

  const directRuns = [];
  const directResponse = await invokeWebhookHandler(createHandler({ inboundRuns: directRuns }), {
    contentType: "application/json",
    body: createBody({ post_id: "post-direct", channel_type: "D", text: "direct message" }),
  });
  assert.equal(directResponse.statusCode, 200);
  assert.deepEqual(JSON.parse(directResponse.body), { ok: true, status: "dispatched" });
  assert.equal(directRuns.length, 1);

  const allRuns = [];
  const allResponse = await invokeWebhookHandler(
    createHandler({ channelConfig: { responseMode: "all" }, inboundRuns: allRuns, client: undefined }),
    {
      contentType: "application/json",
      body: createBody({ post_id: "post-all", text: "ambient root post" }),
    },
  );
  assert.equal(allResponse.statusCode, 200);
  assert.deepEqual(JSON.parse(allResponse.body), { ok: true, status: "dispatched" });
  assert.equal(allRuns.length, 1);
});

test("explicit kChat mentions require an @ prefix in every conversation", async () => {
  const { createPotassiumKchatWebhookHandler } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const inboundRuns = [];
  const channelConfig = { responseMode: "explicit_mentions", mentionAliases: ["@Helper"] };
  const handler = createPotassiumKchatWebhookHandler({
    cfg: { channels: { kchat: channelConfig } }, channelConfig,
    env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
    runtime: createKchatRuntimeStub({ inboundRuns }),
    client: { kchat: { async getuser() { return { id: "bot-user", username: "Potassium.Bot", name: "Potassium Bot" }; } } },
  });
  const cases = [
    [{ text: "please @potassium.bot help" }, true],
    [{ text: "hello @POTASSIUM BOT!" }, true],
    [{ text: "Helper, ask @helper please" }, true],
    [{ text: "@helper please", root_id: "thread-root" }, true],
    [{ text: "@helper please", channel_type: "D" }, true],
    [{ text: "@helper please", channel_type: "G" }, true],
    [{ text: "Potassium.Bot please" }, false],
    [{ text: "@Potassium.Botextra" }, false],
    [{ text: "x@Potassium.Bot" }, false],
    [{ text: "continuation", root_id: "thread-root" }, false],
    [{ text: "hello", channel_type: "D" }, false],
    [{ text: "hello", channel_type: "G" }, false],
    [{ text: "@helper loop", user_id: "bot-user", user_name: "Potassium.Bot" }, false],
  ];
  for (const [index, [payload, expected]] of cases.entries()) {
    const before = inboundRuns.length;
    const response = await invokeWebhookHandler(handler, {
      contentType: "application/json",
      body: JSON.stringify({ token: "expected-placeholder", channel_id: "channel-123", post_id: `strict-${index}`,
        user_id: "human-user", user_name: "alice", ...payload }),
    });
    assert.equal(JSON.parse(response.body).status, expected ? "dispatched" : "dropped", JSON.stringify(payload));
    assert.equal(inboundRuns.length, before + Number(expected));
    if (expected) assert.equal(inboundRuns.at(-1).adapter.ingest().rawText, payload.text);
  }
  const selfAllowedRuns = [];
  const selfAllowedConfig = { ...channelConfig, ignoreSelfMessages: false };
  const selfAllowed = createPotassiumKchatWebhookHandler({
    cfg: { channels: { kchat: selfAllowedConfig } }, channelConfig: selfAllowedConfig,
    env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
    runtime: createKchatRuntimeStub({ inboundRuns: selfAllowedRuns }),
    client: { kchat: { async getuser() { return { id: "bot-user", username: "Potassium.Bot" }; } } },
  });
  const response = await invokeWebhookHandler(selfAllowed, { contentType: "application/json", body: JSON.stringify({
    token: "expected-placeholder", channel_id: "channel-123", post_id: "strict-self-allowed", user_id: "bot-user", text: "@helper hello",
  }) });
  assert.equal(JSON.parse(response.body).status, "dispatched");
  assert.equal(selfAllowedRuns.length, 1);
});

test("explicit kChat mentions keep the self-message guard when identity lookup fails", async () => {
  const { dispatchKchatWebSocketEvent } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const channelConfig = { responseMode: "explicit_mentions", mentionAliases: ["@Helper"], websocketChannelScope: "all" };
  const inboundRuns = [];
  const result = await dispatchKchatWebSocketEvent({
    cfg: { channels: { kchat: channelConfig } },
    channelConfig,
    runtime: createKchatRuntimeStub({ inboundRuns }),
    frame: {
      event: "posted",
      data: { post: JSON.stringify({ id: "post-123", channel_id: "channel-123", user_id: "user-123", message: "@helper hello" }) },
      broadcast: {},
      seq: 1,
    },
    client: { kchat: { async getuser() { throw new Error("fixture identity lookup failed"); } } },
  });
  assert.equal(result.dispatched, false);
  assert.equal(result.reason, "identity_unavailable");
  assert.equal(inboundRuns.length, 0);
});

test("kChat inbound webhook response gate caches identity per handler", async () => {
  const { createPotassiumKchatWebhookHandler } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const inboundRuns = [];
  let getUserCalls = 0;
  const handler = createPotassiumKchatWebhookHandler({
    cfg: { channels: { kchat: {} } },
    channelConfig: {},
    env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
    runtime: createKchatRuntimeStub({ inboundRuns }),
    client: {
      kchat: {
        async getuser() {
          getUserCalls += 1;
          return { id: "bot-user", username: "Potassium.Bot", name: "Potassium Bot" };
        },
      },
    },
  });
  const createBody = (postId) =>
    JSON.stringify({
      token: "expected-placeholder",
      channel_id: "channel-123",
      post_id: postId,
      user_id: "user-123",
      user_name: "alice",
      text: "general channel chatter",
    });

  for (const postId of ["post-cache-1", "post-cache-2"]) {
    const response = await invokeWebhookHandler(handler, {
      contentType: "application/json",
      body: createBody(postId),
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { ok: true, status: "dropped" });
  }

  assert.equal(inboundRuns.length, 0);
  assert.equal(getUserCalls, 1);
});

test("kChat inbound webhook response gate drops self messages and fails closed without identity", async () => {
  const { createPotassiumKchatWebhookHandler, dispatchKchatInboundWebhookEvent, normalizeKchatOutgoingWebhookPayload } =
    await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const currentUserClient = {
    kchat: {
      async getuser() {
        return { id: "bot-user", username: "Potassium.Bot", name: "Potassium Bot" };
      },
    },
  };
  const selfResult = await dispatchKchatInboundWebhookEvent({
    channelConfig: {},
    runtime: createKchatRuntimeStub({ inboundRuns: [] }),
    client: currentUserClient,
    inbound: normalizeKchatOutgoingWebhookPayload({
      channel_id: "channel-123",
      post_id: "post-self",
      user_id: "bot-user",
      user_name: "Potassium.Bot",
      text: "@Potassium.Bot loop candidate",
    }),
  });
  assert.deepEqual(selfResult, {
    dispatched: false,
    reason: "self_message",
    channelId: "channel-123",
    userId: "bot-user",
    userName: "Potassium.Bot",
  });

  const identityFailureRuns = [];
  const warnings = [];
  const failingIdentityClient = {
    kchat: {
      async getuser() {
        throw new Error("identity lookup failed token=secret-token");
      },
    },
  };
  const handler = createPotassiumKchatWebhookHandler({
    cfg: { channels: { kchat: {} } },
    channelConfig: {},
    env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
    runtime: createKchatRuntimeStub({ inboundRuns: identityFailureRuns }),
    client: failingIdentityClient,
    log: {
      warn(message) {
        warnings.push(message);
      },
    },
  });
  const response = await invokeWebhookHandler(handler, {
    contentType: "application/json",
    body: JSON.stringify({
      token: "expected-placeholder",
      channel_id: "channel-123",
      post_id: "post-identity-failure",
      user_id: "user-123",
      user_name: "alice",
      text: "@Potassium.Bot please respond",
    }),
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { ok: true, status: "dropped" });
  assert.equal(identityFailureRuns.length, 0);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /token=\[redacted\]/);
  assert.equal(warnings[0].includes("secret-token"), false);
  assert.equal(warnings[0].includes("@Potassium.Bot please respond"), false);
});

test("kChat inbound webhook parses form and payload-wrapped bodies", async () => {
  const { createPotassiumKchatWebhookHandler, parseKchatWebhookBody } = await import(
    pathToFileURL(join(repositoryRoot, "index.js")).href
  );
  const calls = [];
  const handler = createPotassiumKchatWebhookHandler({
    cfg: { channels: { kchat: { enabled: true, responseMode: "all" } } },
    channelConfig: { responseMode: "all" },
    env: { INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN: "expected-placeholder" },
    runtime: {
      channel: {
        inbound: {
          async run(params) {
            calls.push(params);
          },
        },
      },
    },
  });

  const form = new URLSearchParams({
    token: "expected-placeholder",
    channel_id: "channel-123",
    post_id: "post-123",
    user_name: "alice",
    text: "plain form",
  });
  const formResponse = await invokeWebhookHandler(handler, {
    contentType: "application/x-www-form-urlencoded",
    body: form.toString(),
  });

  const nested = parseKchatWebhookBody(
    new URLSearchParams({
      payload: JSON.stringify({
        token: "expected-placeholder",
        channel_id: "channel-456",
        post_id: "post-456",
        user_name: "bob",
        text: "nested form",
      }),
    }).toString(),
    "application/x-www-form-urlencoded",
  );

  assert.equal(formResponse.statusCode, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].raw.text, "plain form");
  assert.equal(nested.channel_id, "channel-456");
  assert.equal(nested.text, "nested form");
});

test("kChat inbound normalization preserves thread context and redacts tokens", async () => {
  const { normalizeKchatOutgoingWebhookPayload } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);

  const normalized = normalizeKchatOutgoingWebhookPayload({
    token: "placeholder-token",
    channel_name: "alerts",
    team_domain: "main",
    post_id: "post-789",
    rootId: "root-789",
    userName: "charlie",
    text: "threaded inbound",
    timestamp: 1710000000,
  });

  assert.equal(normalized.id, "post-789");
  assert.equal(normalized.rootId, "root-789");
  assert.equal(normalized.conversationId, "main/alerts");
  assert.equal(normalized.timestamp, 1710000000000);
  assert.equal(normalized.sender.username, "charlie");
  assert.equal(normalized.raw.token, "[redacted]");
});

test("kChat response-mode helpers resolve identity, aliases, threads, and DM channel types", async () => {
  const {
    hasKchatExistingThread,
    isKchatDirectOrGroupDm,
    isKchatMessageAddressedToAliases,
    matchKchatMentionAlias,
    normalizeKchatOutgoingWebhookPayload,
    resolveKchatCurrentUserId,
    resolveKchatCurrentUserIdentity,
    resolveKchatExistingThreadRootId,
    resolveKchatInboundConversationKind,
    resolveKchatMentionAliases,
    resolveKchatResponseMode,
  } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const calls = [];
  const abortController = new AbortController();
  const operations = {
    async getuser(request) {
      calls.push(request);
      return {
        data: {
          id: "bot-user-id",
          username: "Potassium.Bot",
          first_name: "Potassium",
          last_name: "Bot",
        },
      };
    },
  };

  const identity = await resolveKchatCurrentUserIdentity(operations, { signal: abortController.signal });
  assert.deepEqual(identity, {
    id: "bot-user-id",
    username: "Potassium.Bot",
    name: "Potassium Bot",
  });
  assert.deepEqual(calls[0].path, { user_id: "me" });
  assert.equal(calls[0].signal, abortController.signal);
  assert.equal(await resolveKchatCurrentUserId(operations), "bot-user-id");

  const aliases = resolveKchatMentionAliases(identity, {
    mentionAliases: ["@SupportBot", "potassium.bot", "Ops Desk", "  "],
  });
  assert.deepEqual(aliases, ["Potassium.Bot", "Potassium Bot", "SupportBot", "Ops Desk"]);
  assert.equal(resolveKchatResponseMode({}), "mentions");
  assert.equal(resolveKchatResponseMode({ responseMode: "all" }), "all");
  assert.equal(resolveKchatResponseMode({ responseMode: "invalid" }), "mentions");

  assert.deepEqual(matchKchatMentionAlias("please help @supportbot", aliases), {
    alias: "SupportBot",
    token: "@supportbot",
    atMention: true,
  });
  assert.equal(isKchatMessageAddressedToAliases("Can POTASSIUM BOT: help here?", aliases), true);
  assert.equal(isKchatMessageAddressedToAliases("route this to ops desk, please", aliases), true);
  assert.equal(isKchatMessageAddressedToAliases("SupportBot. please help", aliases), true);
  assert.equal(isKchatMessageAddressedToAliases("supportbotanywhere should not match", aliases), false);
  assert.equal(isKchatMessageAddressedToAliases("cc @supportbot2 should not match", aliases), false);
  assert.equal(isKchatMessageAddressedToAliases("cc @supportbot.name should not match", aliases), false);

  const directThread = normalizeKchatOutgoingWebhookPayload({
    channel_id: "direct-channel",
    channel_type: "D",
    post_id: "reply-post",
    root_id: "root-post",
    user_name: "alice",
    text: "threaded direct message",
  });
  assert.equal(resolveKchatExistingThreadRootId(directThread), "root-post");
  assert.equal(hasKchatExistingThread(directThread), true);
  assert.equal(resolveKchatInboundConversationKind(directThread), "direct");
  assert.equal(isKchatDirectOrGroupDm(directThread), true);

  const groupThread = normalizeKchatOutgoingWebhookPayload({
    channel_id: "group-channel",
    channelType: "G",
    post_id: "group-reply",
    rootId: "group-root",
    user_name: "bob",
    text: "threaded group message",
  });
  assert.equal(resolveKchatExistingThreadRootId(groupThread), "group-root");
  assert.equal(resolveKchatInboundConversationKind(groupThread), "group");
  assert.equal(isKchatDirectOrGroupDm(groupThread), true);

  const channelRoot = normalizeKchatOutgoingWebhookPayload({
    channel_id: "public-channel",
    channel_type: "O",
    post_id: "root-post",
    user_name: "charlie",
    text: "root channel message",
  });
  assert.equal(hasKchatExistingThread(channelRoot), false);
  assert.equal(resolveKchatInboundConversationKind(channelRoot), "channel");
  assert.equal(isKchatDirectOrGroupDm(channelRoot), false);
});

test("kChat WebSocket helpers derive URLs and normalize posted events", async () => {
  const {
    createKchatWebSocketAuthFrame,
    dispatchKchatWebSocketEvent,
    normalizeKchatWebSocketPostEvent,
    resolveKchatWebSocketUrl,
  } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const inboundRuns = [];

  assert.equal(
    resolveKchatWebSocketUrl({ teamName: "main-team" }),
    "wss://websocket.kchat.infomaniak.com/app/kchat-key?protocol=7&client=liquid-potassium&version=0.3.0&flash=false",
  );
  assert.equal(
    resolveKchatWebSocketUrl({ websocketProtocol: "mattermost", apiBaseUrl: "http://localhost:8065/custom/path?ignored=true" }),
    "ws://localhost:8065/api/v4/websocket",
  );
  assert.deepEqual(createKchatWebSocketAuthFrame("placeholder-token"), {
    seq: 1,
    action: "authentication_challenge",
    data: {
      token: "placeholder-token",
    },
  });

  const frame = {
    event: "posted",
    data: {
      channel_name: "test",
      sender_name: "alice",
      post: JSON.stringify({
        id: "post-ws-123",
        channel_id: "channel-123",
        user_id: "user-123",
        message: "hello over websocket",
        create_at: 1710000000000,
      }),
    },
    broadcast: {
      team_id: "team-123",
    },
    seq: 2,
  };
  const createFrame = (postId) => ({
    ...frame,
    data: {
      ...frame.data,
      post: JSON.stringify({
        id: postId,
        channel_id: "channel-123",
        user_id: "user-123",
        message: `message for ${postId}`,
        create_at: 1710000000000,
      }),
    },
  });

  assert.deepEqual(normalizeKchatWebSocketPostEvent(frame, { teamName: "main-team" }), {
    channel_id: "channel-123",
    channel_name: "test",
    team_domain: "main-team",
    team_id: "team-123",
    post_id: "post-ws-123",
    user_id: "user-123",
    user_name: "alice",
    text: "hello over websocket",
    create_at: 1710000000000,
  });

  assert.deepEqual(
    await dispatchKchatWebSocketEvent({
      cfg: { channels: { kchat: { teamName: "main-team", websocketChannelIds: ["other-channel"] } } },
      channelConfig: { teamName: "main-team", websocketChannelIds: ["other-channel"] },
      runtime: createKchatRuntimeStub({ inboundRuns }),
      frame,
    }),
    {
      dispatched: false,
      reason: "channel_not_allowed",
      postId: "post-ws-123",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  );
  assert.equal(inboundRuns.length, 0);

  assert.deepEqual(
    await dispatchKchatWebSocketEvent({
      cfg: {
        channels: {
          kchat: { teamName: "main-team", websocketChannelScope: "all", websocketChannelIds: ["other-channel"], responseMode: "all" },
        },
      },
      channelConfig: { teamName: "main-team", websocketChannelScope: "all", websocketChannelIds: ["other-channel"], responseMode: "all" },
      runtime: createKchatRuntimeStub({ inboundRuns }),
      frame,
    }),
    {
      dispatched: true,
      inboundId: "post-ws-123",
      postId: "post-ws-123",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  );
  assert.equal(inboundRuns.length, 1);

  assert.deepEqual(
    await dispatchKchatWebSocketEvent({
      cfg: {
        channels: {
          kchat: { teamName: "main-team", websocketChannelScope: "all", ignoredUserIds: ["user-123"], responseMode: "all" },
        },
      },
      channelConfig: { teamName: "main-team", websocketChannelScope: "all", ignoredUserIds: ["user-123"], responseMode: "all" },
      runtime: createKchatRuntimeStub({ inboundRuns }),
      frame,
    }),
    {
      dispatched: false,
      reason: "ignored_sender",
      postId: "post-ws-123",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  );
  assert.equal(inboundRuns.length, 1);

  const missingChannelFrame = {
    event: "posted",
    data: {
      channel_name: "test",
      sender_name: "alice",
      post: JSON.stringify({
        id: "post-ws-missing-channel",
        user_id: "user-123",
        message: "missing channel id",
        create_at: 1710000000000,
      }),
    },
    broadcast: {
      team_id: "team-123",
    },
    seq: 3,
  };
  assert.deepEqual(
    await dispatchKchatWebSocketEvent({
      cfg: {
        channels: {
          kchat: {
            teamName: "main-team",
            websocketChannelScope: "all",
            defaultChannel: "id:configured-default-channel",
            responseMode: "all",
          },
        },
      },
      channelConfig: {
        teamName: "main-team",
        websocketChannelScope: "all",
        defaultChannel: "id:configured-default-channel",
        responseMode: "all",
      },
      runtime: createKchatRuntimeStub({ inboundRuns }),
      frame: missingChannelFrame,
    }),
    {
      dispatched: false,
      reason: "missing_reply_channel",
      postId: "post-ws-missing-channel",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  );
  assert.equal(inboundRuns.length, 1);

  const dedupeState = new Map();
  const duplicateRuns = [];
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: { channels: { kchat: { teamName: "main-team", websocketChannelScope: "all", responseMode: "all" } } },
        channelConfig: { teamName: "main-team", websocketChannelScope: "all", responseMode: "all" },
        runtime: createKchatRuntimeStub({ inboundRuns: duplicateRuns }),
        frame,
        dedupeState,
      })
    ).dispatched,
    true,
  );
  assert.deepEqual(
    await dispatchKchatWebSocketEvent({
      cfg: { channels: { kchat: { teamName: "main-team", websocketChannelScope: "all", responseMode: "all" } } },
      channelConfig: { teamName: "main-team", websocketChannelScope: "all", responseMode: "all" },
      runtime: createKchatRuntimeStub({ inboundRuns: duplicateRuns }),
      frame,
      dedupeState,
    }),
    {
      dispatched: false,
      reason: "duplicate_post",
      postId: "post-ws-123",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  );
  assert.equal(duplicateRuns.length, 1);

  const noDedupeRuns = [];
  const noDedupeState = new Map();
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: {
          channels: {
            kchat: { teamName: "main-team", websocketChannelScope: "all", websocketDedupeWindowMs: 0, responseMode: "all" },
          },
        },
        channelConfig: { teamName: "main-team", websocketChannelScope: "all", websocketDedupeWindowMs: 0, responseMode: "all" },
        runtime: createKchatRuntimeStub({ inboundRuns: noDedupeRuns }),
        frame,
        dedupeState: noDedupeState,
      })
    ).dispatched,
    true,
  );
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: {
          channels: {
            kchat: { teamName: "main-team", websocketChannelScope: "all", websocketDedupeWindowMs: 0, responseMode: "all" },
          },
        },
        channelConfig: { teamName: "main-team", websocketChannelScope: "all", websocketDedupeWindowMs: 0, responseMode: "all" },
        runtime: createKchatRuntimeStub({ inboundRuns: noDedupeRuns }),
        frame,
        dedupeState: noDedupeState,
      })
    ).dispatched,
    true,
  );
  assert.equal(noDedupeRuns.length, 2);

  const expiredDedupeRuns = [];
  const expiredDedupeState = new Map([["post-ws-123", Date.now() - 10_000]]);
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: {
          channels: {
            kchat: { teamName: "main-team", websocketChannelScope: "all", websocketDedupeWindowMs: 1, responseMode: "all" },
          },
        },
        channelConfig: { teamName: "main-team", websocketChannelScope: "all", websocketDedupeWindowMs: 1, responseMode: "all" },
        runtime: createKchatRuntimeStub({ inboundRuns: expiredDedupeRuns }),
        frame,
        dedupeState: expiredDedupeState,
      })
    ).dispatched,
    true,
  );
  assert.equal(expiredDedupeRuns.length, 1);
  assert.equal(expiredDedupeState.size, 1);
  assert.equal(expiredDedupeState.has("post-ws-123"), true);

  const cappedDedupeRuns = [];
  const cappedDedupeState = new Map();
  for (const postId of ["post-cap-1", "post-cap-2", "post-cap-3"]) {
    assert.equal(
      (
        await dispatchKchatWebSocketEvent({
          cfg: {
            channels: {
              kchat: { teamName: "main-team", websocketChannelScope: "all", websocketDedupeMaxEntries: 2, responseMode: "all" },
            },
          },
          channelConfig: { teamName: "main-team", websocketChannelScope: "all", websocketDedupeMaxEntries: 2, responseMode: "all" },
          runtime: createKchatRuntimeStub({ inboundRuns: cappedDedupeRuns }),
          frame: createFrame(postId),
          dedupeState: cappedDedupeState,
        })
      ).dispatched,
      true,
    );
  }
  assert.deepEqual([...cappedDedupeState.keys()], ["post-cap-2", "post-cap-3"]);
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: {
          channels: {
            kchat: { teamName: "main-team", websocketChannelScope: "all", websocketDedupeMaxEntries: 2, responseMode: "all" },
          },
        },
        channelConfig: { teamName: "main-team", websocketChannelScope: "all", websocketDedupeMaxEntries: 2, responseMode: "all" },
        runtime: createKchatRuntimeStub({ inboundRuns: cappedDedupeRuns }),
        frame: createFrame("post-cap-1"),
        dedupeState: cappedDedupeState,
      })
    ).dispatched,
    true,
  );
  assert.equal(cappedDedupeRuns.length, 4);
  assert.deepEqual([...cappedDedupeState.keys()], ["post-cap-3", "post-cap-1"]);
});

test("kChat WebSocket response gate handles addressed and unaddressed posts", async () => {
  const { dispatchKchatWebSocketEvent } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const currentUserClient = {
    kchat: {
      async getuser() {
        return { id: "bot-user", username: "Potassium.Bot", name: "Potassium Bot" };
      },
    },
  };
  const baseConfig = { teamName: "main-team", websocketChannelScope: "all" };
  const createFrame = ({ postId, message, rootId, channelType, userId = "user-123", senderName = "alice" }) => ({
    event: "posted",
    data: {
      channel_name: "test",
      sender_name: senderName,
      post: JSON.stringify({
        id: postId,
        channel_id: "channel-123",
        user_id: userId,
        message,
        create_at: 1710000000000,
        ...(rootId ? { root_id: rootId } : {}),
        ...(channelType ? { channel_type: channelType } : {}),
      }),
    },
    broadcast: {
      team_id: "team-123",
    },
    seq: 2,
  });

  const notAddressedRuns = [];
  assert.deepEqual(
    await dispatchKchatWebSocketEvent({
      cfg: { channels: { kchat: baseConfig } },
      channelConfig: baseConfig,
      runtime: createKchatRuntimeStub({ inboundRuns: notAddressedRuns }),
      frame: createFrame({ postId: "post-ws-not-addressed", message: "general channel chatter" }),
      client: currentUserClient,
    }),
    {
      dispatched: false,
      reason: "not_addressed",
      postId: "post-ws-not-addressed",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  );
  assert.equal(notAddressedRuns.length, 0);

  const mentionRuns = [];
  const mentionText = "hey @SupportBot please keep this exact text";
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: { channels: { kchat: { ...baseConfig, mentionAliases: ["SupportBot"] } } },
        channelConfig: { ...baseConfig, mentionAliases: ["SupportBot"] },
        runtime: createKchatRuntimeStub({ inboundRuns: mentionRuns }),
        frame: createFrame({ postId: "post-ws-mentioned", message: mentionText }),
        client: currentUserClient,
      })
    ).dispatched,
    true,
  );
  assert.equal(mentionRuns.length, 1);
  assert.equal(mentionRuns[0].adapter.ingest().rawText, mentionText);

  const threadRuns = [];
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: { channels: { kchat: baseConfig } },
        channelConfig: baseConfig,
        runtime: createKchatRuntimeStub({ inboundRuns: threadRuns }),
        frame: createFrame({ postId: "post-ws-thread", rootId: "root-ws-thread", message: "thread continuation" }),
        client: currentUserClient,
      })
    ).dispatched,
    true,
  );
  assert.equal(threadRuns.length, 1);

  const directRuns = [];
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: { channels: { kchat: baseConfig } },
        channelConfig: baseConfig,
        runtime: createKchatRuntimeStub({ inboundRuns: directRuns }),
        frame: createFrame({ postId: "post-ws-direct", channelType: "D", message: "direct message" }),
        client: currentUserClient,
      })
    ).dispatched,
    true,
  );
  assert.equal(directRuns.length, 1);

  const selfRuns = [];
  assert.deepEqual(
    await dispatchKchatWebSocketEvent({
      cfg: { channels: { kchat: baseConfig } },
      channelConfig: baseConfig,
      runtime: createKchatRuntimeStub({ inboundRuns: selfRuns }),
      frame: createFrame({
        postId: "post-ws-self",
        channelType: "D",
        userId: "bot-user",
        senderName: "Potassium.Bot",
        message: "@Potassium.Bot loop candidate",
      }),
      client: currentUserClient,
    }),
    {
      dispatched: false,
      reason: "self_message",
      postId: "post-ws-self",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "bot-user",
      userName: "Potassium.Bot",
    },
  );
  assert.equal(selfRuns.length, 0);

  const identityFailureRuns = [];
  const warnings = [];
  assert.deepEqual(
    await dispatchKchatWebSocketEvent({
      cfg: { channels: { kchat: baseConfig } },
      channelConfig: baseConfig,
      runtime: createKchatRuntimeStub({ inboundRuns: identityFailureRuns }),
      frame: createFrame({ postId: "post-ws-identity-failure", message: "@Potassium.Bot please respond" }),
      client: {
        kchat: {
          async getuser() {
            throw new Error("identity lookup failed token=secret-token");
          },
        },
      },
      log: {
        warn(message) {
          warnings.push(message);
        },
      },
    }),
    {
      dispatched: false,
      reason: "not_addressed",
      postId: "post-ws-identity-failure",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  );
  assert.equal(identityFailureRuns.length, 0);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /token=\[redacted\]/);
  assert.equal(warnings[0].includes("secret-token"), false);
  assert.equal(warnings[0].includes("@Potassium.Bot please respond"), false);

  const allRuns = [];
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: { channels: { kchat: { ...baseConfig, responseMode: "all" } } },
        channelConfig: { ...baseConfig, responseMode: "all" },
        runtime: createKchatRuntimeStub({ inboundRuns: allRuns }),
        frame: createFrame({ postId: "post-ws-all", message: "ambient root post" }),
      })
    ).dispatched,
    true,
  );
  assert.equal(allRuns.length, 1);
});

test("kChat WebSocket inbound reply context preserves channel and thread roots", async () => {
  const { dispatchKchatWebSocketEvent } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);

  const threadedRuns = [];
  const threadedFrame = {
    event: "posted",
    data: {
      channel_name: "support",
      sender_name: "alice",
      post: JSON.stringify({
        id: "reply-post-123",
        root_id: "thread-root-123",
        channel_id: "actual-support-channel",
        user_id: "user-123",
        message: "question in existing thread",
        create_at: 1710000000000,
      }),
    },
    broadcast: {
      team_id: "team-123",
    },
    seq: 4,
  };
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: { channels: { kchat: { teamName: "main-team", websocketChannelScope: "all", defaultChannel: "id:wrong-default-channel" } } },
        channelConfig: { teamName: "main-team", websocketChannelScope: "all", defaultChannel: "id:wrong-default-channel" },
        runtime: createKchatRuntimeStub({ inboundRuns: threadedRuns, realContext: true }),
        frame: threadedFrame,
      })
    ).dispatched,
    true,
  );
  const threadedTurn = await threadedRuns[0].adapter.resolveTurn(threadedRuns[0].adapter.ingest());
  assert.equal(threadedTurn.ctxPayload.To, "id:actual-support-channel");
  assert.equal(threadedTurn.ctxPayload.NativeChannelId, "actual-support-channel");
  assert.equal(threadedTurn.ctxPayload.MessageThreadId, "thread-root-123");
  assert.equal(threadedTurn.ctxPayload.ReplyToId, "thread-root-123");
  assert.equal(threadedTurn.ctxPayload.SessionKey, "session-actual-support-channel:thread:thread-root-123");
  assert.deepEqual(threadedTurn.delivery.durable({ text: "agent reply" }, { kind: "final" }), {
    to: "id:actual-support-channel",
    threadId: "thread-root-123",
    replyToId: "thread-root-123",
    requiredCapabilities: { text: true, replyTo: true, thread: true },
  });

  const rootRuns = [];
  const rootFrame = {
    event: "posted",
    data: {
      channel_name: "support",
      sender_name: "alice",
      post: JSON.stringify({
        id: "root-post-456",
        channel_id: "actual-support-channel",
        user_id: "user-123",
        message: "new root question",
        create_at: 1710000000000,
      }),
    },
    broadcast: {
      team_id: "team-123",
    },
    seq: 5,
  };
  assert.equal(
    (
      await dispatchKchatWebSocketEvent({
        cfg: {
          channels: {
            kchat: {
              teamName: "main-team",
              websocketChannelScope: "all",
              defaultChannel: "id:wrong-default-channel",
              responseMode: "all",
            },
          },
        },
        channelConfig: {
          teamName: "main-team",
          websocketChannelScope: "all",
          defaultChannel: "id:wrong-default-channel",
          responseMode: "all",
        },
        runtime: createKchatRuntimeStub({ inboundRuns: rootRuns, realContext: true }),
        frame: rootFrame,
      })
    ).dispatched,
    true,
  );
  const rootTurn = await rootRuns[0].adapter.resolveTurn(rootRuns[0].adapter.ingest());
  assert.equal(rootTurn.ctxPayload.To, "id:actual-support-channel");
  assert.equal(rootTurn.ctxPayload.NativeChannelId, "actual-support-channel");
  assert.equal(rootTurn.ctxPayload.MessageThreadId, "root-post-456");
  assert.equal(rootTurn.ctxPayload.ReplyToId, "root-post-456");
  assert.equal(rootTurn.ctxPayload.SessionKey, "session-actual-support-channel:thread:root-post-456");
  assert.deepEqual(rootTurn.delivery.durable({ text: "agent reply" }, { kind: "final" }), {
    to: "id:actual-support-channel",
    threadId: "root-post-456",
    replyToId: "root-post-456",
    requiredCapabilities: { text: true, replyTo: true, thread: true },
  });
});

test("kChat WebSocket connection authenticates and dispatches posted events", async () => {
  const { runKchatWebSocketConnection } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const inboundRuns = [];
  const dispatchResults = [];
  const debugLogs = [];
  const abortController = new AbortController();
  MockWebSocket.instances = [];

  await assert.rejects(
    runKchatWebSocketConnection({
      cfg: { channels: { kchat: { teamName: "main-team" } } },
      channelConfig: { teamName: "main-team" },
      token: websocketFixtureToken,
      WebSocketImpl: MockWebSocket,
    }),
    /websocketChannelIds is required unless websocketChannelScope="all"/,
  );

  await assert.rejects(
    runKchatWebSocketConnection({
      cfg: { channels: { kchat: { teamName: "main-team", websocketChannelScope: "selected" } } },
      channelConfig: { teamName: "main-team", websocketChannelScope: "selected" },
      token: websocketFixtureToken,
      WebSocketImpl: MockWebSocket,
    }),
    /websocketChannelScope="selected" requires/,
  );

  const connection = runKchatWebSocketConnection({
    cfg: {
      channels: {
        kchat: {
          teamName: "main-team",
          websocketProtocol: "mattermost",
          websocketChannelIds: ["channel-123"],
          ignoredUserIds: ["ignored-user"],
          responseMode: "all",
        },
      },
    },
    channelConfig: {
      teamName: "main-team",
      websocketProtocol: "mattermost",
      websocketChannelIds: ["channel-123"],
      ignoredUserIds: ["ignored-user"],
      responseMode: "all",
    },
    token: "placeholder-token",
    WebSocketImpl: MockWebSocket,
    runtime: createKchatRuntimeStub({ inboundRuns }),
    abortSignal: abortController.signal,
    log: {
      debug(message) {
        debugLogs.push(message);
      },
    },
    onDispatchResult(result) {
      dispatchResults.push(result);
    },
  });

  await waitImmediate();
  const socket = MockWebSocket.instances[0];
  assert.equal(socket.url, "wss://main-team.kchat.infomaniak.com/api/v4/websocket");
  assert.deepEqual(JSON.parse(socket.sent[0]), {
    seq: 1,
    action: "authentication_challenge",
    data: {
      token: "placeholder-token",
    },
  });

  socket.emitMessage(
    JSON.stringify({
      status: "OK",
      seq_reply: 1,
    }),
  );
  socket.emitMessage(
    JSON.stringify({
      event: "posted",
      data: {
        channel_name: "other",
        sender_name: "alice",
        post: JSON.stringify({
          id: "post-ws-ignored",
          channel_id: "other-channel",
          user_id: "user-123",
          message: "this text must not be logged",
          create_at: 1710000000000,
        }),
      },
      broadcast: {
        team_id: "team-123",
      },
      seq: 2,
    }),
  );
  socket.emitMessage(
    JSON.stringify({
      event: "posted",
      data: {
        channel_name: "test",
        sender_name: "bob",
        post: JSON.stringify({
          id: "post-ws-ignored-sender",
          channel_id: "channel-123",
          user_id: "ignored-user",
          message: "ignored sender text must not be logged",
          create_at: 1710000000000,
        }),
      },
      broadcast: {
        team_id: "team-123",
      },
      seq: 2,
    }),
  );
  socket.emitMessage(
    JSON.stringify({
      event: "posted",
      data: {
        channel_name: "test",
        sender_name: "alice",
        post: JSON.stringify({
          id: "post-ws-456",
          channel_id: "channel-123",
          user_id: "user-123",
          message: "ping from websocket",
          create_at: 1710000000000,
        }),
      },
      broadcast: {
        team_id: "team-123",
      },
      seq: 2,
    }),
  );
  await waitImmediate();

  assert.equal(inboundRuns.length, 1);
  assert.equal(inboundRuns[0].raw.text, "ping from websocket");
  assert.equal(inboundRuns[0].raw.post_id, "post-ws-456");
  assert.deepEqual(dispatchResults, [
    {
      dispatched: false,
      reason: "channel_not_allowed",
      postId: "post-ws-ignored",
      channelId: "other-channel",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
    {
      dispatched: false,
      reason: "ignored_sender",
      postId: "post-ws-ignored-sender",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "ignored-user",
      userName: "bob",
    },
    {
      dispatched: true,
      inboundId: "post-ws-456",
      postId: "post-ws-456",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  ]);
  assert.match(debugLogs.join("\n"), /reason=channel_not_allowed/);
  assert.match(debugLogs.join("\n"), /reason=ignored_sender/);
  assert.match(debugLogs.join("\n"), /postId=post-ws-ignored/);
  assert.equal(debugLogs.join("\n").includes("this text must not be logged"), false);
  assert.equal(debugLogs.join("\n").includes("ignored sender text must not be logged"), false);

  abortController.abort();
  await connection;
  assert.equal(socket.closed, true);
});

test("kChat WebSocket not-addressed diagnostics stay identifier-only", async () => {
  const { runKchatWebSocketConnection } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const inboundRuns = [];
  const dispatchResults = [];
  const debugLogs = [];
  const abortController = new AbortController();
  MockWebSocket.instances = [];

  const connection = runKchatWebSocketConnection({
    cfg: { channels: { kchat: { teamName: "main-team", websocketProtocol: "mattermost", websocketChannelIds: ["channel-123"] } } },
    channelConfig: { teamName: "main-team", websocketProtocol: "mattermost", websocketChannelIds: ["channel-123"] },
    token: "placeholder-token",
    WebSocketImpl: MockWebSocket,
    runtime: createKchatRuntimeStub({ inboundRuns }),
    client: {
      kchat: {
        async getuser() {
          return { id: "bot-user", username: "Potassium.Bot" };
        },
      },
    },
    abortSignal: abortController.signal,
    log: {
      debug(message) {
        debugLogs.push(message);
      },
    },
    onDispatchResult(result) {
      dispatchResults.push(result);
    },
  });

  await waitImmediate();
  const socket = MockWebSocket.instances[0];
  socket.emitMessage(JSON.stringify({ status: "OK", seq_reply: 1 }));
  socket.emitMessage(
    JSON.stringify({
      event: "posted",
      data: {
        channel_name: "test",
        sender_name: "alice",
        post: JSON.stringify({
          id: "post-ws-not-addressed-log",
          channel_id: "channel-123",
          user_id: "user-123",
          message: "sensitive body must not be logged",
          create_at: 1710000000000,
        }),
      },
      broadcast: {
        team_id: "team-123",
      },
      seq: 2,
    }),
  );

  await waitForCondition(() => dispatchResults.length === 1);
  assert.equal(inboundRuns.length, 0);
  assert.deepEqual(dispatchResults, [
    {
      dispatched: false,
      reason: "not_addressed",
      postId: "post-ws-not-addressed-log",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  ]);
  assert.match(debugLogs.join("\n"), /reason=not_addressed/);
  assert.match(debugLogs.join("\n"), /postId=post-ws-not-addressed-log/);
  assert.match(debugLogs.join("\n"), /channelId=channel-123/);
  assert.equal(debugLogs.join("\n").includes("sensitive body must not be logged"), false);
  assert.equal(debugLogs.join("\n").includes("placeholder-token"), false);

  abortController.abort();
  await connection;
  assert.equal(socket.closed, true);
});

test("kChat WebSocket dispatch failure logs are redacted", async () => {
  const { runKchatWebSocketConnection } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const errors = [];
  const abortController = new AbortController();
  MockWebSocket.instances = [];

  const connection = runKchatWebSocketConnection({
    cfg: {
      channels: {
        kchat: { teamName: "main-team", websocketProtocol: "mattermost", websocketChannelIds: ["channel-123"], responseMode: "all" },
      },
    },
    channelConfig: { teamName: "main-team", websocketProtocol: "mattermost", websocketChannelIds: ["channel-123"], responseMode: "all" },
    token: "placeholder-token",
    WebSocketImpl: MockWebSocket,
    runtime: {
      channel: {
        inbound: {
          async run() {
            throw new Error("dispatch failed token=secret-token Bearer secret-token");
          },
        },
      },
    },
    abortSignal: abortController.signal,
    log: {
      error(message) {
        errors.push(message);
      },
    },
  });

  await waitImmediate();
  const socket = MockWebSocket.instances[0];
  socket.emitMessage(JSON.stringify({ status: "OK", seq_reply: 1 }));
  socket.emitMessage(
    JSON.stringify({
      event: "posted",
      data: {
        channel_name: "test",
        sender_name: "alice",
        post: JSON.stringify({
          id: "post-ws-redacted-error",
          channel_id: "channel-123",
          user_id: "user-123",
          message: "this message dispatch fails",
          create_at: 1710000000000,
        }),
      },
      broadcast: {
        team_id: "team-123",
      },
      seq: 2,
    }),
  );

  await waitForCondition(() => errors.length === 1);
  assert.match(errors[0], /token=\[redacted\]/);
  assert.match(errors[0], /Bearer \[redacted\]/);
  assert.equal(errors[0].includes("secret-token"), false);

  abortController.abort();
  await connection;
  assert.equal(socket.closed, true);
});

test("kChat WebSocket dispatch queue bounds concurrent post handling", async () => {
  const { runKchatWebSocketConnection } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const inboundRuns = [];
  const dispatchResults = [];
  const debugLogs = [];
  const abortController = new AbortController();
  let releaseFirstDispatch;
  let firstDispatchStarted;
  const firstDispatchStartedPromise = new Promise((resolve) => {
    firstDispatchStarted = resolve;
  });
  const releaseFirstDispatchPromise = new Promise((resolve) => {
    releaseFirstDispatch = resolve;
  });
  MockWebSocket.instances = [];

  const connection = runKchatWebSocketConnection({
    cfg: {
      channels: {
        kchat: {
          teamName: "main-team",
          websocketProtocol: "mattermost",
          websocketChannelIds: ["channel-123"],
          websocketDispatchConcurrency: 1,
          websocketDispatchQueueSize: 1,
          responseMode: "all",
        },
      },
    },
    channelConfig: {
      teamName: "main-team",
      websocketProtocol: "mattermost",
      websocketChannelIds: ["channel-123"],
      websocketDispatchConcurrency: 1,
      websocketDispatchQueueSize: 1,
      responseMode: "all",
    },
    token: "placeholder-token",
    WebSocketImpl: MockWebSocket,
    runtime: createKchatRuntimeStub({
      inboundRuns,
      async onInboundRun() {
        if (inboundRuns.length === 1) {
          firstDispatchStarted();
          await releaseFirstDispatchPromise;
        }
      },
    }),
    abortSignal: abortController.signal,
    log: {
      debug(message) {
        debugLogs.push(message);
      },
    },
    onDispatchResult(result) {
      dispatchResults.push(result);
    },
  });

  await waitImmediate();
  const socket = MockWebSocket.instances[0];
  socket.emitMessage(
    JSON.stringify({
      status: "OK",
      seq_reply: 1,
    }),
  );

  const createPostedFrame = (postId) =>
    JSON.stringify({
      event: "posted",
      data: {
        channel_name: "test",
        sender_name: "alice",
        post: JSON.stringify({
          id: postId,
          channel_id: "channel-123",
          user_id: "user-123",
          message: `message body for ${postId} must not be logged`,
          create_at: 1710000000000,
        }),
      },
      broadcast: {
        team_id: "team-123",
      },
      seq: 2,
    });

  socket.emitMessage(createPostedFrame("post-queue-1"));
  socket.emitMessage(createPostedFrame("post-queue-2"));
  socket.emitMessage(createPostedFrame("post-queue-1"));
  socket.emitMessage(createPostedFrame("post-queue-2"));
  socket.emitMessage(createPostedFrame("post-queue-3"));
  await firstDispatchStartedPromise;
  await flushAsyncCallbacks();

  assert.equal(inboundRuns.length, 1);
  assert.deepEqual(dispatchResults, [
    {
      dispatched: false,
      reason: "duplicate_post",
      postId: "post-queue-1",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
    {
      dispatched: false,
      reason: "duplicate_post",
      postId: "post-queue-2",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
    {
      dispatched: false,
      reason: "dispatch_queue_full",
      postId: "post-queue-3",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  ]);
  assert.match(debugLogs.join("\n"), /reason=duplicate_post/);
  assert.match(debugLogs.join("\n"), /reason=dispatch_queue_full/);
  assert.equal(debugLogs.join("\n").includes("message body for post-queue-1"), false);
  assert.equal(debugLogs.join("\n").includes("message body for post-queue-2"), false);
  assert.equal(debugLogs.join("\n").includes("message body for post-queue-3"), false);

  releaseFirstDispatch();
  for (let index = 0; inboundRuns.length < 2 && index < 8; index += 1) {
    await waitImmediate();
  }

  assert.equal(inboundRuns.length, 2);
  assert.deepEqual(dispatchResults.slice(3), [
    {
      dispatched: true,
      inboundId: "post-queue-1",
      postId: "post-queue-1",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
    {
      dispatched: true,
      inboundId: "post-queue-2",
      postId: "post-queue-2",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  ]);

  socket.emitMessage(createPostedFrame("post-queue-3"));
  for (let index = 0; inboundRuns.length < 3 && index < 8; index += 1) {
    await waitImmediate();
  }

  assert.equal(inboundRuns.length, 3);
  assert.deepEqual(dispatchResults.at(-1), {
    dispatched: true,
    inboundId: "post-queue-3",
    postId: "post-queue-3",
    channelId: "channel-123",
    teamId: "team-123",
    userId: "user-123",
    userName: "alice",
  });

  abortController.abort();
  await connection;
  assert.equal(socket.closed, true);
});

test("kChat WebSocket gateway refreshes env token between reconnect attempts", async () => {
  const { startKchatWebSocketGatewayAccount } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const tokenEnvName = "POTASSIUM_TEST_KCHAT_WS_TOKEN";
  const env = {
    [tokenEnvName]: "token-one",
  };
  const abortController = new AbortController();
  const channelConfig = {
    teamName: "main-team",
    websocketProtocol: "mattermost",
    websocketChannelScope: "all",
    tokenEnvName,
    websocketReconnectInitialMs: 0,
    websocketReconnectMaxMs: 0,
  };
  MockWebSocket.instances = [];

  const gateway = startKchatWebSocketGatewayAccount({
    cfg: { channels: { kchat: channelConfig } },
    channelConfig,
    env,
    WebSocketImpl: MockWebSocket,
    runtime: createKchatRuntimeStub({ inboundRuns: [] }),
    abortSignal: abortController.signal,
  });

  await waitForCondition(() => MockWebSocket.instances.length === 1 && MockWebSocket.instances[0].sent.length > 0);
  assert.equal(JSON.parse(MockWebSocket.instances[0].sent[0]).data.token, "token-one");

  env[tokenEnvName] = "token-two";
  MockWebSocket.instances[0].close();

  await waitForCondition(() => MockWebSocket.instances.length === 2 && MockWebSocket.instances[1].sent.length > 0);
  assert.equal(JSON.parse(MockWebSocket.instances[1].sent[0]).data.token, "token-two");

  abortController.abort();
  await gateway;
  assert.equal(MockWebSocket.instances[1].closed, true);
});

test("kChat WebSocket gateway redacts reconnect failure warnings", async () => {
  const { startKchatWebSocketGatewayAccount } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const abortController = new AbortController();
  const warnLogs = [];

  class ThrowingWebSocket {
    constructor() {
      throw new Error("connect failed token=secret-token Bearer secret-token");
    }
  }

  await startKchatWebSocketGatewayAccount({
    cfg: { channels: { kchat: { teamName: "main-team", websocketProtocol: "mattermost", websocketChannelScope: "all" } } },
    channelConfig: { teamName: "main-team", websocketProtocol: "mattermost", websocketChannelScope: "all", websocketReconnectInitialMs: 0 },
    token: "placeholder-token",
    WebSocketImpl: ThrowingWebSocket,
    runtime: createKchatRuntimeStub({ inboundRuns: [] }),
    abortSignal: abortController.signal,
    log: {
      warn(message) {
        warnLogs.push(message);
        abortController.abort();
      },
    },
  });

  assert.equal(warnLogs.length, 1);
  assert.match(warnLogs[0], /token=\[redacted\]/);
  assert.match(warnLogs[0], /Bearer \[redacted\]/);
  assert.equal(warnLogs[0].includes("secret-token"), false);
});

test("kChat WebSocket gateway reports privacy-safe runtime health", async () => {
  const { startKchatWebSocketGatewayAccount } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const abortController = new AbortController();
  const statusUpdates = [];
  const channelConfig = {
    teamName: "main-team",
    websocketProtocol: "mattermost",
    websocketChannelScope: "all",
    websocketReconnectInitialMs: 0,
    websocketReconnectMaxMs: 0,
    responseMode: "all",
  };
  MockWebSocket.instances = [];

  const gateway = startKchatWebSocketGatewayAccount({
    cfg: { channels: { kchat: channelConfig } },
    channelConfig,
    token: websocketFixtureToken,
    WebSocketImpl: MockWebSocket,
    runtime: createKchatRuntimeStub({ inboundRuns: [] }),
    abortSignal: abortController.signal,
    statusSink(patch) {
      statusUpdates.push(patch);
    },
  });

  await waitForCondition(() => MockWebSocket.instances.length === 1 && MockWebSocket.instances[0].sent.length > 0);
  const startedUpdate = statusUpdates[0];
  assert.equal(startedUpdate?.running, true);
  assert.equal(startedUpdate?.connected, false);
  assert.equal(startedUpdate?.reconnectAttempts, 0);
  assert.equal(typeof startedUpdate?.lastStartAt, "number");
  assert.equal(startedUpdate?.lastError, null);

  const socket = MockWebSocket.instances[0];
  socket.emitMessage(JSON.stringify({ status: "OK", seq_reply: 1 }));
  await waitForCondition(() => statusUpdates.some((patch) => patch.connected === true));
  const connectedUpdate = statusUpdates.find((patch) => patch.connected === true);
  assert.equal(connectedUpdate?.reconnectAttempts, 0);
  assert.equal(typeof connectedUpdate?.lastConnectedAt, "number");
  assert.equal(connectedUpdate?.lastError, null);

  socket.emitMessage(
    JSON.stringify({
      event: "posted",
      data: {
        channel_name: "test",
        post: JSON.stringify({
          id: "post-runtime-health",
          channel_id: "channel-123",
          user_id: "user-123",
          message: "private post body must not enter channel status",
          create_at: 1710000000000,
        }),
      },
      broadcast: { team_id: "team-123" },
    }),
  );
  await waitForCondition(() => statusUpdates.some((patch) => typeof patch.lastInboundAt === "number"));
  assert.equal(statusUpdates.some((patch) => typeof patch.lastEventAt === "number"), true);

  socket.close();
  await waitForCondition(() => MockWebSocket.instances.length === 2 && statusUpdates.some((patch) => patch.reconnectAttempts === 1));
  const disconnectUpdate = statusUpdates.find((patch) => patch.reconnectAttempts === 1);
  assert.equal(disconnectUpdate?.connected, false);
  assert.equal(typeof disconnectUpdate?.lastDisconnect?.at, "number");
  assert.equal(disconnectUpdate?.lastDisconnect?.error, undefined);

  abortController.abort();
  await gateway;
  const stoppedUpdate = statusUpdates.at(-1);
  assert.equal(stoppedUpdate?.running, false);
  assert.equal(stoppedUpdate?.connected, false);
  assert.equal(typeof stoppedUpdate?.lastStopAt, "number");

  const serializedStatus = JSON.stringify(statusUpdates);
  assert.equal(serializedStatus.includes("private post body must not enter channel status"), false);
  assert.equal(serializedStatus.includes(websocketFixtureToken), false);
});

test("kChat WebSocket gateway records generic reconnect errors without secrets", async () => {
  const { startKchatWebSocketGatewayAccount } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const abortController = new AbortController();
  const statusUpdates = [];

  class ThrowingWebSocket {
    constructor() {
      throw new Error("connect failed message=private-body token=secret-token Bearer secret-token");
    }
  }

  await startKchatWebSocketGatewayAccount({
    cfg: { channels: { kchat: { teamName: "main-team", websocketProtocol: "mattermost", websocketChannelScope: "all" } } },
    channelConfig: {
      teamName: "main-team",
      websocketProtocol: "mattermost",
      websocketChannelScope: "all",
      websocketReconnectInitialMs: 0,
      websocketReconnectMaxMs: 0,
    },
    token: websocketFixtureToken,
    WebSocketImpl: ThrowingWebSocket,
    runtime: createKchatRuntimeStub({ inboundRuns: [] }),
    abortSignal: abortController.signal,
    statusSink(patch) {
      statusUpdates.push(patch);
      if (patch.lastError) {
        abortController.abort();
      }
    },
  });

  const failureUpdate = statusUpdates.find((patch) => patch.lastError === "kChat WebSocket connection failed.");
  assert.equal(failureUpdate?.reconnectAttempts, 1);
  assert.deepEqual(failureUpdate?.lastDisconnect?.error, "kChat WebSocket connection failed.");
  const serializedStatus = JSON.stringify(statusUpdates);
  assert.equal(serializedStatus.includes("private-body"), false);
  assert.equal(serializedStatus.includes("secret-token"), false);
  assert.equal(serializedStatus.includes(websocketFixtureToken), false);
});

test("kChat Infomaniak Echo WebSocket subscribes and dispatches posted events", async () => {
  const { runKchatWebSocketConnection } = await import(pathToFileURL(join(repositoryRoot, "index.js")).href);
  const inboundRuns = [];
  const dispatchResults = [];
  const statusUpdates = [];
  const fetchCalls = [];
  const abortController = new AbortController();
  MockWebSocket.instances = [];

  const fetch = async (url, init = {}) => {
    fetchCalls.push({ url: String(url), method: init.method ?? "GET", body: String(init.body ?? "") });
    if (String(url).endsWith("/api/v4/teams/name/main-team")) {
      return jsonResponse({ id: "team-123", name: "main-team" });
    }
    if (String(url).endsWith("/api/v4/users/me")) {
      return jsonResponse({ id: "user-self", username: "bot-user" });
    }
    if (String(url).endsWith("/broadcasting/auth")) {
      const body = new URLSearchParams(String(init.body ?? ""));
      return jsonResponse({
        auth: `kchat-key:${body.get("channel_name")}-signature`,
        ...(body.get("channel_name")?.startsWith("presence-") ? { channel_data: JSON.stringify({ user_id: "user-self" }) } : {}),
      });
    }

    throw new Error(`unexpected fetch ${url}`);
  };

  const connection = runKchatWebSocketConnection({
    cfg: { channels: { kchat: { teamName: "main-team", websocketChannelIds: ["channel-123"], responseMode: "all" } } },
    channelConfig: { teamName: "main-team", websocketChannelIds: ["channel-123"], responseMode: "all" },
    token: "placeholder-token",
    WebSocketImpl: MockWebSocket,
    fetch,
    runtime: createKchatRuntimeStub({ inboundRuns }),
    abortSignal: abortController.signal,
    statusSink(patch) {
      statusUpdates.push(patch);
    },
    onDispatchResult(result) {
      dispatchResults.push(result);
    },
  });

  await waitImmediate();
  const socket = MockWebSocket.instances[0];
  assert.equal(
    socket.url,
    "wss://websocket.kchat.infomaniak.com/app/kchat-key?protocol=7&client=liquid-potassium&version=0.3.0&flash=false",
  );

  socket.emitMessage(
    JSON.stringify({
      event: "pusher:connection_established",
      data: JSON.stringify({
        socket_id: "1234.5678",
        activity_timeout: 30,
      }),
    }),
  );
  await waitImmediate();
  await waitImmediate();

  assert.deepEqual(fetchCalls.map((call) => [call.method, call.url]), [
    ["GET", "https://main-team.kchat.infomaniak.com/api/v4/teams/name/main-team"],
    ["GET", "https://main-team.kchat.infomaniak.com/api/v4/users/me"],
    ["POST", "https://main-team.kchat.infomaniak.com/broadcasting/auth"],
    ["POST", "https://main-team.kchat.infomaniak.com/broadcasting/auth"],
  ]);
  assert.deepEqual(
    socket.sent.map((value) => JSON.parse(value).data.channel),
    ["private-team.team-123", "presence-teamUser.user-self"],
  );
  assert.equal(statusUpdates.some((patch) => patch.connected === true), false);

  socket.emitMessage(
    JSON.stringify({
      event: "pusher_internal:subscription_succeeded",
      channel: "presence-teamUser.user-self",
      data: JSON.stringify({ presence: {} }),
    }),
  );
  await waitForCondition(() => statusUpdates.some((patch) => patch.connected === true));
  socket.emitMessage(
    JSON.stringify({
      event: "posted",
      channel: "presence-teamUser.user-self",
      data: JSON.stringify({
        channel_name: "test",
        sender_name: "alice",
        team_id: "team-123",
        channel_id: "channel-123",
        post: JSON.stringify({
          id: "post-echo-123",
          channel_id: "channel-123",
          user_id: "user-123",
          message: "ping from echo",
          create_at: 1710000000000,
        }),
      }),
    }),
  );
  await waitImmediate();

  assert.equal(inboundRuns.length, 1);
  assert.equal(inboundRuns[0].raw.text, "ping from echo");
  assert.equal(inboundRuns[0].raw.post_id, "post-echo-123");
  assert.equal(statusUpdates.some((patch) => typeof patch.lastInboundAt === "number"), true);
  assert.deepEqual(dispatchResults, [
    {
      dispatched: true,
      inboundId: "post-echo-123",
      postId: "post-echo-123",
      channelId: "channel-123",
      teamId: "team-123",
      userId: "user-123",
      userName: "alice",
    },
  ]);

  abortController.abort();
  await connection;
  assert.equal(socket.closed, true);
});

test("runtime entry rejects direct bearer-token config", async () => {
  const plugin = (await import(pathToFileURL(join(repositoryRoot, "index.js")).href)).default;

  assert.throws(
    () =>
      plugin.register({
        pluginConfig: { token: "placeholder" },
        registerTool() {},
      }),
    /Direct Infomaniak token config is disabled/,
  );
});

test("shipped JavaScript files do not import process-spawning APIs", async () => {
  const packageJson = JSON.parse(await readFile(join(repositoryRoot, "package.json"), "utf8"));
  const files = await listPackagedJavaScriptFiles(packageJson.files);

  for (const filePath of files) {
    const source = await readFile(filePath, "utf8");
    for (const dangerousImport of dangerousRuntimeImports) {
      assert.equal(
        source.includes(dangerousImport),
        false,
        `${relative(repositoryRoot, filePath)} must not reference ${dangerousImport}`,
      );
    }
  }
});

async function listPackagedJavaScriptFiles(entries) {
  const files = [];

  for (const entry of entries) {
    const path = join(repositoryRoot, entry);
    await collectJavaScriptFiles(path, files);
  }

  return files;
}

async function listPackagedTextFiles(entries) {
  const files = [];

  for (const entry of entries) {
    const path = join(repositoryRoot, entry);
    await collectTextFiles(path, files);
  }

  return files;
}

async function collectJavaScriptFiles(path, files) {
  const pathStat = await stat(path);

  if (pathStat.isFile()) {
    if (path.endsWith(".js") || path.endsWith(".mjs") || path.endsWith(".cjs")) {
      files.push(path);
    }
    return;
  }

  if (!pathStat.isDirectory()) {
    return;
  }

  const entries = await readdir(path, { withFileTypes: true });
  for (const entry of entries) {
    await collectJavaScriptFiles(join(path, entry.name), files);
  }
}

async function collectTextFiles(path, files) {
  const pathStat = await stat(path);

  if (pathStat.isFile()) {
    if (isPackagedTextFile(path)) {
      files.push(path);
    }
    return;
  }

  if (!pathStat.isDirectory()) {
    return;
  }

  const entries = await readdir(path, { withFileTypes: true });
  for (const entry of entries) {
    await collectTextFiles(join(path, entry.name), files);
  }
}

function isPackagedTextFile(path) {
  return (
    path.endsWith(".js") ||
    path.endsWith(".json") ||
    path.endsWith(".md") ||
    path.endsWith(".txt") ||
    path.endsWith("LICENSE") ||
    path.endsWith("SECURITY.md")
  );
}

async function invokeWebhookHandler(handler, { body, contentType }) {
  const req = Readable.from([body]);
  req.socket = { destroyed: false, writableEnded: false };
  req.method = "POST";
  req.headers = {
    "content-type": contentType,
    "content-length": String(Buffer.byteLength(body)),
  };

  const response = {
    statusCode: 200,
    headers: {},
    body: "",
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    end(value = "") {
      this.body = String(value);
    },
  };

  const handled = await handler(req, response);
  assert.equal(handled, true);
  return response;
}

async function flushAsyncCallbacks(iterations = 8) {
  for (let index = 0; index < iterations; index += 1) {
    await Promise.resolve();
  }
}

function createKchatRuntimeStub({ inboundRuns, routeCalls = [], contextCalls = [], realContext = false, onInboundRun }) {
  return {
    channel: {
      inbound: {
        async run(params) {
          inboundRuns.push(params);
          await onInboundRun?.(params);
        },
        buildContext(params) {
          contextCalls.push(params);
          return realContext ? buildChannelInboundEventContext(params) : params;
        },
      },
      routing: {
        resolveAgentRoute(params) {
          routeCalls.push(params);
          return {
            agentId: "agent-123",
            accountId: params.accountId,
            sessionKey: `session-${params.peer.id}`,
            mainSessionKey: "main-session-123",
          };
        },
      },
      session: {
        resolveStorePath(_storeConfig, { agentId }) {
          return `/tmp/openclaw-test/${agentId}`;
        },
        async recordInboundSession() {},
      },
      reply: {
        async dispatchReplyWithBufferedBlockDispatcher() {},
      },
    },
  };
}

class MockWebSocket {
  static instances = [];

  constructor(url) {
    this.url = String(url);
    this.sent = [];
    this.closed = false;
    this.listeners = new Map();
    MockWebSocket.instances.push(this);
    queueMicrotask(() => this.emit("open", {}));
  }

  send(value) {
    this.sent.push(String(value));
  }

  close() {
    this.closed = true;
    this.emit("close", {});
  }

  addEventListener(eventName, handler) {
    const listeners = this.listeners.get(eventName) ?? [];
    listeners.push(handler);
    this.listeners.set(eventName, listeners);
  }

  removeEventListener(eventName, handler) {
    const listeners = this.listeners.get(eventName) ?? [];
    this.listeners.set(
      eventName,
      listeners.filter((listener) => listener !== handler),
    );
  }

  emitMessage(data) {
    this.emit("message", { data });
  }

  emit(eventName, event) {
    for (const listener of this.listeners.get(eventName) ?? []) {
      listener(event);
    }
  }
}

async function waitImmediate() {
  await new Promise((resolve) => setImmediate(resolve));
}

async function waitForCondition(condition, message = "condition was not met") {
  for (let index = 0; index < 20; index += 1) {
    if (condition()) {
      return;
    }
    await waitImmediate();
  }

  assert.fail(message);
}

function jsonResponse(payload) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      "content-type": "application/json",
    },
  });
}

test("kChat shared inbound selects bounded earlier same-thread history", async () => {
  const { dispatchKchatInboundWebhookEvent, normalizeKchatOutgoingWebhookPayload } = await import("../index.js");
  const requests = [];
  const timestamp = 1710000003000;
  const posts = {
    root: { id: "root", channel_id: "channel", user_id: "alice", message: "root text", create_at: timestamp - 2000, delete_at: 0 },
    earlier: { id: "earlier", root_id: "root", channel_id: "channel", user_id: "bob", message: "earlier text", create_at: timestamp - 1000, delete_at: 0 },
    current: { id: "current", root_id: "root", channel_id: "channel", user_id: "bob", message: "current text", create_at: timestamp },
    other: { id: "other", root_id: "root", channel_id: "wrong", user_id: "bob", message: "wrong", create_at: timestamp - 2000 },
    thread: { id: "thread", root_id: "wrong", channel_id: "channel", user_id: "bob", message: "wrong thread", create_at: timestamp - 2000 },
    deleted: { id: "deleted", root_id: "root", channel_id: "channel", user_id: "bob", message: "deleted", create_at: timestamp - 2000, delete_at: 10 },
    future: { id: "future", root_id: "root", channel_id: "channel", user_id: "bob", message: "future", create_at: timestamp + 1000 },
  };
  const client = { kchat: { operations: { async getpostthread(request) { requests.push(request); return { posts }; } } } };
  const inbound = normalizeKchatOutgoingWebhookPayload({ channel_id: "channel", post_id: "current", root_id: "root", user_id: "bob", text: "/hello", timestamp });
  const runs = [], contexts = [];
  await dispatchKchatInboundWebhookEvent({ cfg: {}, channelConfig: { responseMode: "all" }, runtime: createKchatRuntimeStub({ inboundRuns: runs, contextCalls: contexts, realContext: true }), inbound, client });
  const turn = await runs[0].adapter.resolveTurn(runs[0].adapter.ingest());
  assert.deepEqual(requests[0].path, { post_id: "root" });
  assert.deepEqual(requests[0].query, { perPage: 12, fromCreateAt: timestamp, direction: "up" });
  assert.ok(requests[0].signal instanceof AbortSignal);
  assert.deepEqual(contexts[0].message.inboundHistory.map((entry) => entry.messageId), ["root", "earlier"]);
  assert.match(contexts[0].message.bodyForAgent, /root text/);
  assert.equal(contexts[0].message.commandBody, "/hello");
  assert.deepEqual(contexts[0].sessionTranscript, { historyLimit: 12, historyKind: "recent" });
  assert.match(turn.ctxPayload.BodyForAgent, /root text[\s\S]*earlier text[\s\S]*\/hello/);
  assert.equal(turn.ctxPayload.CommandBody, "/hello");
  assert.equal(turn.ctxPayload.SessionKey, "session-channel:thread:root");
});

test("kChat thread history failure and unavailable credentials leave the turn usable", async () => {
  const { dispatchKchatInboundWebhookEvent, normalizeKchatOutgoingWebhookPayload } = await import("../index.js");
  const inbound = normalizeKchatOutgoingWebhookPayload({ channel_id: "channel", post_id: "reply", root_id: "root", user_id: "bob", text: "hello", timestamp: 1710000000000 });
  for (const client of [undefined, { kchat: { operations: { async getpostthread() { throw new Error("private server response"); } } } }]) {
    const runs = [], contexts = [];
    await dispatchKchatInboundWebhookEvent({ cfg: {}, channelConfig: { responseMode: "all" }, runtime: createKchatRuntimeStub({ inboundRuns: runs, contextCalls: contexts }), inbound, client });
    await runs[0].adapter.resolveTurn(runs[0].adapter.ingest());
    assert.deepEqual(contexts[0].message.inboundHistory, []);
    assert.equal(contexts[0].message.bodyForAgent, "hello");
  }
});

test("kChat WebSocket history uses the shared snapshot and bounded root fallback", async () => {
  const { dispatchKchatWebSocketEvent } = await import("../index.js");
  const runs = [], contexts = [], calls = [];
  const client = { kchat: { operations: {
    async getpostthread(request) { calls.push(request); return { posts: { earlier: { id: "earlier", root_id: "root", channel_id: "channel", user_id: "bob", message: "earlier", create_at: 1709999999000 } } }; },
    async getpost(request) { calls.push(request); return { id: "root", channel_id: "channel", user_id: "alice", message: "root", create_at: 1709999998000 }; },
  } } };
  const frame = { event: "posted", data: { channel_name: "support", post: JSON.stringify({ id: "current", root_id: "root", channel_id: "channel", user_id: "bob", message: "hello", create_at: 1710000000000 }) }, broadcast: {}, seq: 1 };
  await dispatchKchatWebSocketEvent({ cfg: {}, channelConfig: { responseMode: "all", websocketChannelScope: "all" }, runtime: createKchatRuntimeStub({ inboundRuns: runs, contextCalls: contexts }), frame, client });
  await runs[0].adapter.resolveTurn(runs[0].adapter.ingest());
  assert.deepEqual(contexts[0].message.inboundHistory.map((entry) => entry.messageId), ["root", "earlier"]);
  assert.deepEqual(calls[1].path, { post_id: "root" });
  assert.equal(calls[0].signal, calls[1].signal);
});
