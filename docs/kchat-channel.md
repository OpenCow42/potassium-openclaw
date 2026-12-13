# kChat Channel

Potassium adds a dedicated OpenClaw channel capability named `kchat` for
Infomaniak kChat. The channel lets OpenClaw post into kChat, receive incoming
kChat events, and send replies back to the original channel or thread.

This document covers channel-specific setup. General plugin install and
credential setup live in the [README](../README.md).

## Capabilities

- Send outbound text and media posts to kChat channels.
- Resolve destinations by channel ID, channel name, or `team/channel`.
- Receive inbound kChat events through outgoing webhooks or WebSockets.
- Route replies from inbound events without falling back to a default channel.
- Preserve kChat thread context for root posts and thread replies.
- Publish native kChat typing indicators while OpenClaw prepares replies.
- Optionally set the authenticated kChat user online at reply start.
- Bound WebSocket duplicate suppression and dispatch concurrency.

## Recommended Receive Mode

Use `receiveMode: "websocket"` for most OpenClaw installs. It does not require a
public callback URL and works with hosted Infomaniak kChat through the
Echo/Pusher-compatible socket.

Use `receiveMode: "webhook"` when you already have a public OpenClaw gateway URL
and prefer kChat outgoing webhooks.

Use `receiveMode: "both"` during migrations or debugging, and `disabled` when
the channel should only send outbound messages.

## Thread Context

For a reply with a native thread and timestamp, Potassium reads earlier
accessible posts from that thread. It supplies up to 12 messages in
chronological order, with up to 600 characters from each. The snapshot can
include the root post even when it falls outside the recent reply window.
If the history read fails, OpenClaw processes the current reply with its
existing thread route.

## Response Modes

The default response policy is `responseMode: "mentions"`. In mention mode,
Potassium dispatches an inbound kChat event to OpenClaw only when at least one
of these signals is present:

- the message mentions the authenticated kChat account by username or display
  name;
- the message addresses a configured `mentionAliases` value;
- the message is part of an existing kChat thread;
- the payload is a direct message or group direct message and includes a
  supported channel type.

Set `responseMode: "explicit_mentions"` to require an explicit `@` mention of
the authenticated username, display name, or configured alias anywhere in the
message. This requirement applies to channels, threads, and direct or group
messages.

Set `responseMode: "all"` explicitly when the install should keep the
global-listen behavior and dispatch every accepted inbound kChat message.
Channel selection, ignored senders, duplicate suppression, and missing reply
context checks still apply before dispatch.

Both mention modes ignore messages from the authenticated kChat account by
default to avoid self-reply loops. `ignoreSelfMessages` overrides that default.
Potassium forwards the original message to OpenClaw, including its mention text.

## Minimal WebSocket Config

```json5
{
  plugins: {
    entries: {
      potassium: {
        enabled: true,
        config: {
          tokenEnvName: "INFOMANIAK_TOKEN",
          channels: {
            kchat: {
              enabled: true,
              teamName: "example-team",
              defaultChannel: "id:<channel-id>",
              receiveMode: "websocket",
              responseMode: "mentions",
              websocketProtocol: "infomaniak-echo",
              websocketChannelScope: "selected",
              websocketChannelIds: ["<channel-id>"],
              typingIndicator: true,
              setOnlineOnReplyStart: true
            }
          }
        }
      }
    }
  }
}
```

`INFOMANIAK_TOKEN` must be present in the OpenClaw process environment. The
adapter uses it for outbound posts, WebSocket authentication, typing indicators,
and optional status updates.

## Channel Config

- `enabled`: whether the kChat channel account is enabled.
- `tokenEnvName`: environment variable name for the Infomaniak bearer token.
  Defaults to `INFOMANIAK_TOKEN`.
- `teamName`: default kChat team name. Used for channel-name resolution and for
  deriving `https://<teamName>.kchat.infomaniak.com` when `apiBaseUrl` is not
  set.
- `apiBaseUrl`: optional team-specific kChat API base URL.
- `defaultChannel`: default outbound destination for OpenClaw-initiated posts.
  Inbound replies do not use this as a fallback.
- `setOnline`: optional `set_online` value sent with outbound post creation.
- `typingIndicator`: publishes native kChat typing indicators for inbound
  replies. Defaults to `true`.
- `setOnlineOnReplyStart`: manually sets the authenticated kChat user online
  once when an inbound reply starts. When omitted, it is enabled only when
  `setOnline` is `true`.
- `receiveMode`: `webhook`, `websocket`, `both`, or `disabled`. Defaults to
  `webhook`.
- `responseMode`: `mentions`, `explicit_mentions`, or `all`. Defaults to `mentions`, where Potassium
  responds only when the authenticated account or a configured alias is
  addressed, when the message is in an existing thread, or when a DM/group-DM
  payload includes its channel type. Use `explicit_mentions` to require an
  `@` prefix in all conversation types. Set `all` explicitly for global-listen
  behavior across every accepted inbound message.
- `mentionAliases`: additional complete mention or address aliases that should
  be treated as addressing this kChat account.
- `ignoreSelfMessages`: overrides self-message filtering. When omitted,
  self-message filtering is enabled in both mention modes and disabled
  in `responseMode: "all"`.
- `websocketProtocol`: `infomaniak-echo` for hosted kChat, or `mattermost` for a
  plain Mattermost `/api/v4/websocket` server. Defaults to `infomaniak-echo`.
- `webhookPath`: OpenClaw gateway path for kChat outgoing webhooks. Defaults to
  `/channels/kchat/webhook`.
- `outgoingWebhookTokenEnvName`: environment variable for the webhook
  verification token. Defaults to `INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN`.
- `ignoredUserIds`: kChat sender user IDs to ignore.
- `ignoredUserNames`: kChat sender usernames to ignore.
- `websocketUrl`: optional explicit WebSocket URL.
- `websocketHost`: Infomaniak Echo socket host. Defaults to
  `websocket.kchat.infomaniak.com`.
- `websocketAppKey`: Infomaniak Echo/Pusher app key. Defaults to `kchat-key`.
- `websocketAuthEndpoint`: optional Echo private-channel auth endpoint. Defaults
  to `<apiBaseUrl>/broadcasting/auth`.
- `websocketSubscriptions`: optional explicit Echo subscription channel names.
- `websocketTeamId`: optional kChat team ID override for Echo subscriptions.
- `websocketTeamUserId`: optional kChat team user ID override for Echo
  subscriptions.
- `websocketChannelScope`: `selected` or `all`. Defaults to `selected`, which
  requires `websocketChannelIds`. The only way to accept every visible channel
  is to set `websocketChannelScope: "all"` deliberately.
- `websocketChannelIds`: channel IDs accepted when the WebSocket scope is
  `selected`.
- `websocketDedupeWindowMs`: milliseconds to suppress duplicate WebSocket posts
  by post ID. Defaults to `120000`; set `0` to disable duplicate suppression.
- `websocketDedupeMaxEntries`: maximum post IDs retained in the duplicate
  suppression cache. Defaults to `10000`.
- `websocketDispatchConcurrency`: maximum WebSocket post events dispatched into
  OpenClaw at the same time. Defaults to `1`.
- `websocketDispatchQueueSize`: maximum WebSocket post events waiting for
  dispatch before new events are dropped. Defaults to `100`.

## Outbound Destinations

Outbound posts can target:

- `id:<channel_id>` for a known kChat channel ID.
- `#support` for a channel name in the configured `teamName`.
- `support` for the same channel-name lookup without the hash.
- `example-team/support` for an explicit team/channel lookup.

Thread replies use the root post or reply ID as the kChat thread root ID.

## Inbound Reply Routing

Inbound kChat events are the routing authority for replies. When an event
includes `channel_id`, OpenClaw replies are sent back to `id:<channel_id>`, even
when `defaultChannel` is configured.

Threading rules:

- If the event includes `root_id`, replies stay in that existing thread.
- If the event is a root post with `post_id` and no `root_id`, replies are
  threaded under the original post.
- Events without `channel_id` are dropped or rejected as missing reply context.
  They are not allowed to fall back to `defaultChannel`.

## WebSocket Receive

For hosted Infomaniak kChat, set:

```json5
{
  receiveMode: "websocket",
  websocketProtocol: "infomaniak-echo"
}
```

Potassium connects to Infomaniak's Echo/Pusher-compatible socket, resolves the
team and user IDs from `teamName`, authenticates private subscriptions through
`/broadcasting/auth`, and dispatches `posted` events into OpenClaw.

Use:

```json5
{
  websocketChannelScope: "selected",
  websocketChannelIds: ["<channel-id>"]
}
```

to restrict intake to specific kChat channel IDs. This is the default safety
posture; omitting both `websocketChannelScope` and `websocketChannelIds` fails
closed instead of accepting every visible channel.

Use:

```json5
{
  websocketChannelScope: "all"
}
```

only when the install deliberately accepts posts from every visible kChat
channel. Omitting `websocketChannelIds` does not request all-channel intake;
all-channel intake requires `websocketChannelScope: "all"`.
This controls which channels are accepted from the socket. It does not change
the response policy; set `responseMode: "all"` separately when every accepted
message should dispatch to OpenClaw.

For a plain Mattermost server, set `websocketProtocol: "mattermost"` and
optionally `websocketUrl`.

### Runtime Health

When WebSocket receive mode is active, Potassium reports live account state to
OpenClaw's channel status surface. Use `openclaw status --deep` to
inspect whether the account is running and connected, its reconnect count, and
the latest connection, disconnect, socket-event, and inbound-post timestamps.

`connected` becomes true after a Mattermost authentication reply or an
Infomaniak Echo subscription succeeds; it is false while reconnecting and after
the account stops. Connection failures are reported as generic status messages,
so channel status never includes kChat message text, bearer tokens, or raw
socket errors.

This reports live socket health only. It does not backfill posts sent while the
socket was disconnected.

## Webhook Receive

For webhook mode, create a kChat outgoing webhook that points at the OpenClaw
gateway URL plus `webhookPath`. Store the webhook verification token in
`INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN` or the configured
`outgoingWebhookTokenEnvName`.

kChat/Mattermost outgoing webhook payloads may arrive as JSON,
form-urlencoded fields, or a form `payload` JSON value.

In mention mode, messages from the authenticated kChat account are ignored by
default when Potassium can resolve that identity. For `responseMode: "all"` or
deployments that prefer explicit static filters, add the posting account to
`ignoredUserIds` or `ignoredUserNames` to avoid reply loops.

## Typing And Presence

`typingIndicator` controls native kChat typing events for inbound replies. It is
enabled by default. For threaded replies, Potassium sends the typing event with
the inbound thread root so kChat shows the indicator in the right conversation.

`setOnlineOnReplyStart` controls manual online presence at reply start. It is
different from outbound post `setOnline`, which only affects post creation. A
manual status update can persist until kChat auto-updates it or another status
change occurs.

Typing and status failures are non-fatal. Potassium logs a token-safe warning
and still lets OpenClaw generate and send the final reply.

## Full Example

```json5
{
  plugins: {
    entries: {
      potassium: {
        enabled: true,
        config: {
          tokenEnvName: "INFOMANIAK_TOKEN",
          blockMutating: true,
          allowedDomains: ["kdrive", "mail", "kchat", "urlShortener"],
          channels: {
            kchat: {
              enabled: true,
              teamName: "example-team",
              apiBaseUrl: "https://example-team.kchat.infomaniak.com",
              defaultChannel: "id:<channel-id>",
              setOnline: false,
              typingIndicator: true,
              setOnlineOnReplyStart: true,
              receiveMode: "websocket",
              responseMode: "mentions",
              mentionAliases: ["SupportBot"],
              ignoreSelfMessages: true,
              websocketProtocol: "infomaniak-echo",
              webhookPath: "/channels/kchat/webhook",
              outgoingWebhookTokenEnvName: "INFOMANIAK_KCHAT_OUTGOING_WEBHOOK_TOKEN",
              ignoredUserIds: ["<posting-user-id>"],
              ignoredUserNames: ["<posting-user-name>"],
              websocketChannelScope: "selected",
              websocketChannelIds: ["<channel-id>"],
              websocketDedupeWindowMs: 120000,
              websocketDedupeMaxEntries: 10000,
              websocketDispatchConcurrency: 1,
              websocketDispatchQueueSize: 100
            }
          }
        }
      }
    }
  }
}
```

## Troubleshooting

- A healthy WebSocket means Potassium is receiving live frames. OpenClaw dispatch
  can still drop a frame because the channel is not selected, the sender is
  ignored, the post ID is inside the dedupe window, or the payload is not a
  usable `posted` event.
- A healthy WebSocket does not guarantee typing or status calls were accepted by
  the kChat REST API. Check warnings if typing or online presence does not show.
- WebSocket dispatch is bounded by `websocketDispatchConcurrency` and
  `websocketDispatchQueueSize`. When the queue is full, new post events are
  dropped with `dispatch_queue_full`.
- Drop diagnostics include operational IDs such as post, channel, team, and user
  IDs. They intentionally do not log message text or tokens.
- WebSocket intake is live only. Messages sent while OpenClaw is offline are not
  guaranteed to be backfilled unless another workflow polls known channels.

## Security Notes

Keep bearer/API tokens and webhook verification tokens in environment variables.
Do not commit them to OpenClaw config, docs, tests, or examples.
