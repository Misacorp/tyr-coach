// The budget of a kill switch, in a stack of its own. CloudFormation offers
// budgets only in some regions. A budget itself belongs to the whole account.
import {
  Aws,
  LegacyStackSynthesizer,
  Stack,
  type StackProps,
} from "aws-cdk-lib";
import { CfnBudget } from "aws-cdk-lib/aws-budgets";
import type { Construct } from "constructs";

type Props = StackProps & {
  monthlyDollars: number;
  /** The switch, and the region it is in. */
  topic: string;
  topicRegion: string;
};

export class BudgetStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    const { monthlyDollars, topic, topicRegion, ...rest } = props;
    super(scope, id, {
      env: { region: "us-east-1" },
      // Works with the sign-in alone, so that region needs no bootstrap.
      synthesizer: new LegacyStackSynthesizer(),
      ...rest,
    });
    const address = `arn:${Aws.PARTITION}:sns:${topicRegion}:${Aws.ACCOUNT_ID}:${topic}`;
    new CfnBudget(this, "Month", {
      budget: {
        budgetType: "COST",
        timeUnit: "MONTHLY",
        budgetLimit: { amount: monthlyDollars, unit: "USD" },
      },
      // Again at twice as much, in case somebody started things too early.
      notificationsWithSubscribers: [100, 200].map((threshold) => ({
        notification: {
          notificationType: "ACTUAL",
          comparisonOperator: "GREATER_THAN",
          threshold,
          thresholdType: "PERCENTAGE",
        },
        subscribers: [{ subscriptionType: "SNS", address }],
      })),
    });
  }
}
