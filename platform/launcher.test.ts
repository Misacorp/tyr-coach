import { test } from "node:test";
import assert from "node:assert/strict";
import { admitViewer, type Discord, type LauncherPolicy } from "./launcher.ts";

const policy: LauncherPolicy = {
  applicationId: "100",
  rooms: [
    { module: "tyr", guildId: "10", channelId: "20", viewers: ["1", "2"] },
    { module: "tyr", guildId: "11", channelId: "21", viewers: ["1"] },
  ],
};
const request = { module: "tyr", instanceId: "i-test" };
const instance = {
  application_id: "100",
  instance_id: "i-test",
  launch_id: "30",
  location: { kind: "gc", guild_id: "10", channel_id: "20" },
  users: ["1", "2", "3"],
};
function server(user: string | null = "1", data: unknown = instance): Discord {
  return {
    authenticatedUserId: async () => user,
    getInstance: async () => data,
  };
}

test("two connected friends get only shared read permission for the same launch", async () => {
  const calls: string[][] = [];
  const one = await admitViewer(request, policy, {
    authenticatedUserId: async (app) => {
      calls.push([app]);
      return "1";
    },
    getInstance: async (app, id) => {
      calls.push([app, id]);
      return instance;
    },
  });
  assert.deepEqual(calls, [["100"], ["100", "i-test"]]);
  assert.deepEqual(one, {
    route: "/tyr",
    roomKey: JSON.stringify(["100", "tyr", "10", "20", "i-test", "30"]),
    permission: "room:read",
    userId: "1",
  });
  const two = await admitViewer(request, policy, server("2"));
  assert.deepEqual(two, { ...one, userId: "2" });
  const later = await admitViewer(
    request,
    policy,
    server("1", { ...instance, launch_id: "31" }),
  );
  assert.ok(later);
  assert.notEqual(later.roomKey, one.roomKey);
});

test("unknown modules, forged roles, identities and path segments stop before Discord", async () => {
  let calls = 0;
  const discord = {
    ...server(),
    authenticatedUserId: async () => {
      calls++;
      return "1";
    },
  };
  for (const candidate of [
    null,
    {},
    { ...request, userId: "1" },
    { ...request, role: "host" },
    { ...request, module: "__proto__" },
    { ...request, module: "second" },
    { ...request, instanceId: "../i-test" },
    { ...request, instanceId: "a".repeat(129) },
  ]) {
    assert.equal(await admitViewer(candidate, policy, discord), null);
  }
  assert.equal(calls, 0);
});

test("an absent or unlisted identity cannot look up a room", async () => {
  let calls = 0;
  for (const id of [null, "", "3", "18446744073709551616"]) {
    assert.equal(
      await admitViewer(request, policy, {
        ...server(id),
        getInstance: async () => {
          calls++;
          return instance;
        },
      }),
      null,
    );
  }
  assert.equal(calls, 0);
});

test("reject malformed responses, private channels and mismatched membership", async () => {
  const location = instance.location;
  for (const response of [
    null,
    {},
    { ...instance, users: "1" },
    { ...instance, users: [1] },
    { ...instance, users: ["2"] },
    { ...instance, application_id: "101" },
    { ...instance, instance_id: "i-other" },
    { ...instance, launch_id: null },
    { ...instance, location: { ...location, kind: "pc" } },
    { ...instance, location: { ...location, guild_id: "11" } },
    { ...instance, location: { ...location, channel_id: "21" } },
  ]) {
    assert.equal(
      await admitViewer(request, policy, server("1", response)),
      null,
    );
  }
  const elsewhere = {
    ...instance,
    location: { ...location, guild_id: "11", channel_id: "21" },
  };
  assert.equal(
    await admitViewer(request, policy, server("2", elsewhere)),
    null,
  );
});

test("refresh membership on every call and fail closed on service errors", async () => {
  let connected = true;
  const discord = {
    ...server(),
    getInstance: async () => ({ ...instance, users: connected ? ["1"] : [] }),
  };
  assert.ok(await admitViewer(request, policy, discord));
  connected = false;
  assert.equal(await admitViewer(request, policy, discord), null);
  const outage = async () => {
    throw Error("unavailable");
  };
  for (const dep of ["authenticatedUserId", "getInstance"]) {
    assert.equal(
      await admitViewer(request, policy, { ...server(), [dep]: outage }),
      null,
    );
  }
});
