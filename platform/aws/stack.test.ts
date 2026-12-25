import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { before, test } from "node:test";
import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { fakeStorage } from "../shared/fakes.ts";
import { fakeReplay } from "../shared/synthetic.ts";
import { sha256 } from "../shared/replay.ts";
import { BudgetStack } from "./kill-switch/budget.ts";
import { type Json, run } from "./kill-switch/steps.ts";
import { ReplayStack } from "./stack.ts";

const root = `${import.meta.dirname}/../..`;
let aws: Template;
let budget: Template;
before(() => {
  execFileSync(process.execPath, ["scripts/lambda.mjs"], { cwd: root });
  const budgetTopic = "a-budget";
  const env = { region: "eu-north-1" };
  aws = Template.fromStack(
    new ReplayStack(new App(), "A", { env, budgetTopic }),
  );
  budget = Template.fromStack(
    new BudgetStack(new App(), "B", {
      monthlyDollars: 5,
      topic: budgetTopic,
      topicRegion: env.region,
    }),
  );
});
const only = (type: string) => {
  const found = Object.values(aws.findResources(type));
  assert.equal(found.length, 1, type);
  return found[0].Properties;
};

test("the bucket is private and takes no file twice", () => {
  const { PublicAccessBlockConfiguration, LifecycleConfiguration } =
    only("AWS::S3::Bucket");
  assert.deepEqual(Object.values(PublicAccessBlockConfiguration), [
    true,
    true,
    true,
    true,
  ]);
  assert.equal(LifecycleConfiguration.Rules[0].ExpirationInDays, 7);
  const rules = only("AWS::S3::BucketPolicy").PolicyDocument.Statement;
  assert.ok(rules.every((rule: { Effect: string }) => rule.Effect === "Deny"));
  assert.deepEqual(
    rules.map((rule: { Condition: object }) => rule.Condition),
    [
      { Bool: { "aws:SecureTransport": "false" } },
      { Null: { "s3:if-none-match": "true" } },
      { NumericGreaterThan: { "s3:signatureAge": 240_000 } },
    ],
  );
});

test("nobody has more rights than needed", () => {
  const rights = Object.values(aws.findResources("AWS::IAM::Policy")).flatMap(
    ({ Properties }) =>
      Properties.PolicyDocument.Statement.flatMap(
        (one: { Action: string | string[]; Resource: unknown }) => {
          assert.notEqual(one.Resource, "*");
          return one.Action;
        },
      ),
  );
  assert.deepEqual(rights.sort(), [
    "iam:listAccessKeys",
    "iam:updateAccessKey",
    "lambda:putFunctionConcurrency",
    "logs:CreateLogStream",
    "logs:PutLogEvents",
    "s3:DeleteObject",
    "s3:GetObject",
    "s3:ListBucket",
    "s3:PutObject",
    "sns:Publish",
    "states:StartExecution",
  ]);
  aws.hasResourceProperties("AWS::IAM::Policy", {
    PolicyDocument: {
      Statement: [Match.objectLike({ Action: "s3:PutObject" })],
    },
    Users: Match.anyValue(),
  });
  // Nothing brings the ready-made policies of AWS along, or a public address.
  for (const role of Object.values(aws.findResources("AWS::IAM::Role")))
    assert.equal(role.Properties.ManagedPolicyArns, undefined);
  aws.resourceCountIs("AWS::Lambda::Url", 0);
  assert.deepEqual(only("AWS::Lambda::Permission").SourceAccount, {
    Ref: "AWS::AccountId",
  });
  assert.equal(only("AWS::Lambda::Function").Timeout, 15);
});

test("every alarm and the budget reach the switch", () => {
  const alarms = Object.keys(aws.findResources("AWS::CloudWatch::Alarm"));
  assert.equal(alarms.length, 4);
  const pattern = only("AWS::Events::Rule").EventPattern;
  assert.deepEqual(
    pattern.resources.map((one: Record<string, string[]>) => one["Fn::GetAtt"]),
    alarms.map((name) => [name, "Arn"]),
  );
  assert.deepEqual(pattern.detail, { state: { value: ["ALARM"] } });
  aws.hasResourceProperties("AWS::SNS::Topic", { TopicName: "a-budget" });
  const [month] = Object.values(budget.findResources("AWS::Budgets::Budget"));
  for (const { Subscribers } of month.Properties.NotificationsWithSubscribers)
    assert.match(
      JSON.stringify(Subscribers[0].Address),
      /:sns:eu-north-1:.*:a-budget"/,
    );
});

/** The switch, with stand-ins for the services it calls. */
function flip(broken: string[] = []) {
  const parts = only("AWS::StepFunctions::StateMachine").DefinitionString[
    "Fn::Join"
  ][1] as (string | object)[];
  const machine = JSON.parse(
    parts.map((x) => (typeof x === "string" ? x : "x")).join(""),
  );
  const calls: string[] = [];
  let message: Record<string, unknown> = {};
  const alarm = {
    detail: { alarmName: "TooMuchRuns", state: { reason: "200 > 150" } },
  };
  run(machine, alarm, (resource, input): Record<string, Json> => {
    const action = resource.split(":").at(-1)!;
    if (broken.includes(action)) throw Error("Broken");
    if (action === "publish") message = input.Message as typeof message;
    else calls.push(action + " " + Object.values(input).join(" "));
    return action === "listAccessKeys"
      ? { AccessKeyMetadata: [{ AccessKeyId: "K1" }, { AccessKeyId: "K2" }] }
      : {};
  });
  return { calls, message };
}

test("the switch stops uploads and reading, and says so", () => {
  const { calls, message } = flip();
  assert.deepEqual(calls, [
    "listAccessKeys x",
    "updateAccessKey x K1 Inactive",
    "updateAccessKey x K2 Inactive",
    "putFunctionConcurrency x 0",
  ]);
  assert.equal(message.because, "TooMuchRuns");
  assert.equal(message.reason, "200 > 150");
  assert.deepEqual(message.done, ["Keys of user 1 off", "Function 1 off"]);
});

test("a part that fails never keeps the others running", () => {
  for (const action of ["listAccessKeys", "updateAccessKey"]) {
    const { calls, message } = flip([action]);
    assert.ok(calls.includes("putFunctionConcurrency x 0"), action);
    assert.deepEqual(message.done, ["Keys of user 1 FAILED", "Function 1 off"]);
  }
  const { calls, message } = flip(["putFunctionConcurrency"]);
  assert.ok(calls.includes("updateAccessKey x K2 Inactive"));
  assert.deepEqual(message.done, ["Keys of user 1 off", "Function 1 FAILED"]);
});

test("the packed function reads the file that the event names", async (t) => {
  const { handler } = await import(`${root}/build/lambda/index.mjs`);
  const id = { id: "lambda", secret: "s", token: "t/+=", region: "eu-north-1" };
  const s3 = fakeStorage([id]);
  Object.assign(process.env, {
    SERVER: "https://a.example",
    READER_KEY: "reader-key",
    AWS_ACCESS_KEY_ID: id.id,
    AWS_SECRET_ACCESS_KEY: id.secret,
    AWS_SESSION_TOKEN: id.token,
  });
  const bytes = fakeReplay("not a match");
  const path = "ann/" + (await sha256(bytes)) + "/1";
  s3.files.set(path, bytes);
  const said: string[] = [];
  t.mock.method(console, "log", (text: string) => said.push(text));
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url.startsWith("https://b1.s3.eu-north-1.amazonaws.com/"))
      return s3.answer(new Request(url, init));
    assert.equal(url, "https://a.example/reports/" + path.slice(0, -2));
    return init.method === "PUT"
      ? new Response(null, { status: 201 })
      : Response.json({ player: "bea" });
  });
  const record = {
    awsRegion: "eu-north-1",
    s3: { bucket: { name: "b1" }, object: { key: encodeURIComponent(path) } },
  };
  await handler({ Records: [record] });
  assert.deepEqual(said, ["unreadable"]);
});
