// Stops parts of an app when something runs far above normal, or when a budget
// is passed. Only a person starts them again. See the README beside this file.
//
// It uses Step Functions and no function of its own. A new AWS account may run
// only ten functions at once, and a flood would take all of them.
import { Duration, Stack } from "aws-cdk-lib";
import {
  Alarm,
  ComparisonOperator,
  type IMetric,
  TreatMissingData,
} from "aws-cdk-lib/aws-cloudwatch";
import { Rule } from "aws-cdk-lib/aws-events";
import { SfnStateMachine } from "aws-cdk-lib/aws-events-targets";
import {
  type IUser,
  PolicyStatement,
  ServicePrincipal,
} from "aws-cdk-lib/aws-iam";
import type { IFunction } from "aws-cdk-lib/aws-lambda";
import { Topic } from "aws-cdk-lib/aws-sns";
import { EmailSubscription } from "aws-cdk-lib/aws-sns-subscriptions";
import {
  DefinitionBody,
  type IChainable,
  JsonPath,
  Map,
  Parallel,
  Pass,
  Result,
  StateMachine,
  TaskInput,
} from "aws-cdk-lib/aws-stepfunctions";
import {
  CallAwsService,
  SnsPublish,
} from "aws-cdk-lib/aws-stepfunctions-tasks";
import { Construct } from "constructs";

type Props = {
  /** All access keys of these users stop working. */
  users: IUser[];
  /** These functions stop running. */
  functions: IFunction[];
  /** By name: a sum over a time, and how much of it is no longer normal. */
  tooMuch: Record<string, { metric: IMetric; above: number }>;
  /** The topic of a BudgetStack, in this account and region. */
  budgetTopic: string;
  email: string;
};

export class KillSwitch extends Construct {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id);
    const { users, functions, tooMuch, budgetTopic, email } = props;
    const news = new Topic(this, "News");
    news.addSubscription(new EmailSubscription(email));

    const alarm = (name: string, metric: IMetric, above: number) =>
      new Alarm(this, name, {
        metric,
        threshold: above,
        comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
        evaluationPeriods: 1,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      });
    const alarms = [
      ...Object.entries(tooMuch).map(([name, { metric, above }]) =>
        alarm("TooMuch" + name, metric, above),
      ),
      alarm("OverBudget", this.budget(budgetTopic), 0),
    ];

    const stop = new Parallel(this, "Stop", { resultPath: "$.done" });
    users.forEach((user, i) => stop.branch(this.stopUser(user, i)));
    functions.forEach((one, i) => stop.branch(this.stopFunction(one, i)));
    const machine = new StateMachine(this, "Machine", {
      definitionBody: DefinitionBody.fromChainable(
        stop.next(
          new SnsPublish(this, "Tell", {
            topic: news,
            subject: "The kill switch stopped your app",
            message: TaskInput.fromObject({
              because: JsonPath.stringAt("$.detail.alarmName"),
              reason: JsonPath.stringAt("$.detail.state.reason"),
              done: JsonPath.objectAt("$.done"),
              next: "Find the cause. Then start it again by hand.",
            }),
          }),
        ),
      ),
      timeout: Duration.minutes(10),
    });
    new Rule(this, "OnAlarm", {
      eventPattern: {
        source: ["aws.cloudwatch"],
        detailType: ["CloudWatch Alarm State Change"],
        resources: alarms.map((one) => one.alarmArn),
        detail: { state: { value: ["ALARM"] } },
      },
      targets: [new SfnStateMachine(machine)],
    });
  }

  /** Counts the messages of a budget, so that it is an alarm like the others. */
  private budget(topicName: string) {
    const topic = new Topic(this, "Budget", { topicName });
    const { account, partition } = Stack.of(this);
    topic.addToResourcePolicy(
      new PolicyStatement({
        actions: ["sns:Publish"],
        principals: [new ServicePrincipal("budgets.amazonaws.com")],
        resources: [topic.topicArn],
        conditions: {
          StringEquals: { "aws:SourceAccount": account },
          ArnLike: {
            "aws:SourceArn": `arn:${partition}:budgets::${account}:*`,
          },
        },
      }),
    );
    return topic.metricNumberOfMessagesPublished({
      period: Duration.minutes(5),
      statistic: "Sum",
    });
  }

  /** One failure must not keep the other parts running. */
  private safely(id: string, what: string, task: CallAwsService | Map) {
    const say = (word: string) =>
      new Pass(this, id + word, {
        result: Result.fromString(what + (word === "Off" ? " off" : " FAILED")),
      });
    task.addRetry({ maxAttempts: 5, interval: Duration.seconds(2) });
    task.addCatch(say("Failed"));
    return task.next(say("Off"));
  }

  private stopFunction(one: IFunction, i: number): IChainable {
    const task = new CallAwsService(this, "Function" + i, {
      service: "lambda",
      action: "putFunctionConcurrency",
      parameters: {
        FunctionName: one.functionName,
        ReservedConcurrentExecutions: 0,
      },
      iamResources: [one.functionArn],
    });
    return this.safely("Function" + i, "Function " + (i + 1), task);
  }

  private stopUser(user: IUser, i: number): IChainable {
    const id = "User" + i;
    const list = new CallAwsService(this, id + "Keys", {
      service: "iam",
      action: "listAccessKeys",
      parameters: { UserName: user.userName },
      iamResources: [user.userArn],
    });
    const off = new CallAwsService(this, id + "Key", {
      service: "iam",
      action: "updateAccessKey",
      parameters: {
        UserName: user.userName,
        AccessKeyId: JsonPath.stringAt("$.AccessKeyId"),
        Status: "Inactive",
      },
      iamResources: [user.userArn],
    });
    const each = new Map(this, id + "Each", {
      itemsPath: "$.AccessKeyMetadata",
    });
    each.itemProcessor(off);
    const both = this.safely(id, "Keys of user " + (i + 1), each);
    list.addRetry({ maxAttempts: 5, interval: Duration.seconds(2) });
    list.addCatch(
      new Pass(this, id + "Unknown", {
        result: Result.fromString("Keys of user " + (i + 1) + " FAILED"),
      }),
    );
    return list.next(both);
  }
}
