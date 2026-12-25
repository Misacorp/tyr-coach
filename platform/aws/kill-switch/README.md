# Kill switch

Stops parts of an app at AWS by itself. Only a person starts them again. It knows nothing about Tyr Coach. To use it elsewhere, copy `kill-switch.ts` and `budget.ts`. They need `aws-cdk-lib` and `constructs`.

```
Metric far above normal --> alarm --\
                                     >--> Step Functions --> keys off, functions off --> email
Budget passed --> message --> alarm -/
```

Proven on 25 December 2026: 700 refused requests to S3 in one minute set it off 3 minutes later. The email, the keys and the function were done within two seconds. S3 took up to 20 more seconds to refuse the key, also in addresses signed before.

| Trigger                                                   | How fast                                                                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `tooMuch`: any metrics, each with a highest normal amount | Minutes                                                                                                                   |
| The monthly budget, at 100% and again at 200%             | Its data is [8 to 12 hours old](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html) |

| What stops  | How                                                                                            |
| ----------- | ---------------------------------------------------------------------------------------------- |
| `users`     | All their access keys become inactive                                                          |
| `functions` | Reserved concurrency 0, so nothing starts. Events wait, up to the age that the function allows |

If one part cannot be stopped, the others still are, and the email says `FAILED`.

```ts
const budgetTopic = "my-app-budget";
// In the stack of the app:
new KillSwitch(this, "KillSwitch", {
  users: [signer],
  functions: [reader],
  email: "me@example.com",
  budgetTopic,
  tooMuch: {
    Runs: { metric: reader.metricInvocations(), above: 150 },
  },
});
// Beside it, deployed after it:
new BudgetStack(app, "MyAppBudget", {
  monthlyDollars: 5,
  topic: budgetTopic,
  topicRegion: "eu-north-1",
});
```

- **Two stacks**, because CloudFormation has budgets only in some regions. The check of CDK refused one in `eu-north-1`.
- **No function of its own.** A new account may run only ten at once, and a flood would take them all.
- **The budget counts the whole account.** Give each app its own account, or a second app can stop the first.
- **An alarm works once.** It stops things when it begins, not while it lasts. So find the cause before you start things again.
- **Cost:** alarms and S3 request metrics are billed after the [first ten of each](https://aws.amazon.com/cloudwatch/pricing/), at $0.10 and $0.30 a month. The rest should stay in the free part.

## Try it

Do this once after the first deployment, and after each change here. It really stops the app.

```sh
aws cloudwatch describe-alarms --query "MetricAlarms[].AlarmName"
aws cloudwatch set-alarm-state --alarm-name <one of them> --state-value ALARM --state-reason "A test"
```

## Start again

```sh
aws iam list-access-keys --user-name <user>
aws iam update-access-key --user-name <user> --access-key-id <key> --status Active
aws lambda delete-function-concurrency --function-name <function>
```

A new deployment does not start them, because the stack does not mention these two settings. This was tried too.
