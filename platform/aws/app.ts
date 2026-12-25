// Where CDK starts. Run it with `npm run aws -- diff TyrCoach`, for example.
import { App } from "aws-cdk-lib";
import { BudgetStack } from "./kill-switch/budget.ts";
import { ReplayStack } from "./stack.ts";

const app = new App();
const region = "eu-north-1";
const budgetTopic = "tyr-coach-budget";

new ReplayStack(app, "TyrCoach", {
  description: "Reads uploaded Tyr replays and deletes them",
  env: { region },
  budgetTopic,
});
// Deploy this one second, because it checks that it can reach the topic.
new BudgetStack(app, "TyrCoachBudget", {
  description: "Tells the kill switch of Tyr Coach about the bill",
  monthlyDollars: 5,
  topic: budgetTopic,
  topicRegion: region,
});
