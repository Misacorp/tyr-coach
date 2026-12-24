// Server-only. Adding a trusted tool here grants nobody access by default.
const modules = [{ id: "tyr", route: "/tyr" }] as const;
type Module = (typeof modules)[number];

export type LauncherPolicy = {
  readonly applicationId: string;
  readonly rooms: readonly {
    readonly module: Module["id"];
    readonly guildId: string;
    readonly channelId: string;
    readonly viewers: readonly string[];
  }[];
};

// Construct per request on the server. No identity or group from the client.
export type Discord = {
  // Resolve a current, authenticated identity bound to this application.
  authenticatedUserId(applicationId: string): Promise<string | null>;
  // Fetch a fresh Activity Instance with this app's bot authorization.
  getInstance(applicationId: string, instanceId: string): Promise<unknown>;
};

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function snowflake(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[1-9][0-9]{0,19}$/.test(value) &&
    BigInt(value) <= 0xffffffffffffffffn
  );
}

// Re-evaluate on every request. Never serialize this result as a credential.
export async function admitViewer(
  request: unknown,
  policy: LauncherPolicy,
  discord: Discord,
) {
  if (
    !object(request) ||
    Object.keys(request).length !== 2 ||
    !Object.hasOwn(request, "module") ||
    !Object.hasOwn(request, "instanceId")
  )
    return null;
  const { module, instanceId } = request;
  const target = modules.find((entry) => entry.id === module);
  const { applicationId } = policy;
  if (
    !target ||
    !snowflake(applicationId) ||
    typeof instanceId !== "string" ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(instanceId)
  )
    return null;

  try {
    const userId = await discord.authenticatedUserId(applicationId);
    if (!snowflake(userId)) return null;
    const allowed = policy.rooms.filter(
      (room) =>
        room.module === target.id &&
        Array.isArray(room.viewers) &&
        room.viewers.includes(userId),
    );
    if (!allowed.length) return null;

    const data = await discord.getInstance(applicationId, instanceId);
    if (
      !object(data) ||
      data.application_id !== applicationId ||
      data.instance_id !== instanceId ||
      !snowflake(data.launch_id) ||
      !object(data.location) ||
      data.location.kind !== "gc" ||
      !Array.isArray(data.users) ||
      !data.users.every(snowflake) ||
      !data.users.includes(userId)
    )
      return null;
    const { guild_id: guild, channel_id: channel } = data.location;
    if (
      !snowflake(guild) ||
      !snowflake(channel) ||
      !allowed.some(
        (room) => room.guildId === guild && room.channelId === channel,
      )
    )
      return null;

    // A channel can host successive launches. Never reuse their shared data.
    return Object.freeze({
      route: target.route,
      roomKey: JSON.stringify([
        applicationId,
        target.id,
        guild,
        channel,
        instanceId,
        data.launch_id,
      ]),
      userId,
      permission: "room:read" as const,
    });
  } catch {
    // Includes expired sessions, missing instances, rate limits and outages.
    return null;
  }
}
