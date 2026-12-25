// Everything at AWS: a private bucket for uploads, the function that reads
// them, and the switch that stops both. Read docs/hosting.md first.
import { join } from "node:path";
import {
  CfnOutput,
  CfnParameter,
  Duration,
  RemovalPolicy,
  Stack,
  type StackProps,
} from "aws-cdk-lib";
import { Metric } from "aws-cdk-lib/aws-cloudwatch";
import {
  AnyPrincipal,
  Effect,
  Policy,
  PolicyStatement,
  Role,
  ServicePrincipal,
  User,
} from "aws-cdk-lib/aws-iam";
import { Architecture, Code, Function, Runtime } from "aws-cdk-lib/aws-lambda";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import {
  BlockPublicAccess,
  Bucket,
  type CfnBucket,
  ObjectOwnership,
} from "aws-cdk-lib/aws-s3";
import type { Construct } from "constructs";
import { limits } from "../shared/limits.ts";
import { KillSwitch } from "./kill-switch/kill-switch.ts";

type Props = StackProps & { budgetTopic: string };

export class ReplayStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);
    const server = new CfnParameter(this, "Server", {
      description: "Address of the Worker, without a slash at the end",
      allowedPattern: "https://[a-z0-9.-]+",
    });
    const readerKey = new CfnParameter(this, "ReaderKey", {
      description: "From .reader-key in the private folder",
      noEcho: true,
      minLength: 32,
    });
    const email = new CfnParameter(this, "Email", {
      description: "Who hears that the switch stopped everything",
      allowedPattern: "[^@ ]+@[^@ ]+",
    });

    const log = new LogGroup(this, "Log", {
      retention: RetentionDays.ONE_WEEK,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const role = new Role(this, "ReaderRole", {
      assumedBy: new ServicePrincipal("lambda.amazonaws.com"),
    });
    log.grantWrite(role);
    const reader = new Function(this, "Reader", {
      runtime: Runtime.NODEJS_26_X,
      architecture: Architecture.ARM_64,
      handler: "index.handler",
      code: Code.fromAsset(join(import.meta.dirname, "../../build/lambda")),
      role,
      logGroup: log,
      memorySize: 512,
      timeout: Duration.seconds(15),
      // The first try and one more. Waiting for a turn is not a try.
      retryAttempts: 1,
      maxEventAge: Duration.hours(6),
      environment: {
        SERVER: server.valueAsString,
        READER_KEY: readerKey.valueAsString,
      },
    });
    const mayStart = {
      principal: new ServicePrincipal("s3.amazonaws.com"),
      sourceAccount: this.account,
    };
    reader.addPermission("Uploads", mayStart);

    const bucket = new Bucket(this, "Uploads", {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      objectOwnership: ObjectOwnership.BUCKET_OWNER_ENFORCED,
      enforceSSL: true,
      // Read replays are gone in seconds. These could not be read.
      lifecycleRules: [
        {
          expiration: Duration.days(7),
          abortIncompleteMultipartUploadAfter: Duration.days(1),
        },
      ],
      // Counts every request, also refused ones, which S3 charges for.
      metrics: [{ id: "all" }],
      removalPolicy: RemovalPolicy.DESTROY,
    });
    // CDK's own way needs one more function, only to set this.
    const plain = bucket.node.defaultChild as CfnBucket;
    plain.notificationConfiguration = {
      lambdaConfigurations: [
        { event: "s3:ObjectCreated:Put", function: reader.functionArn },
      ],
    };
    plain.node.addDependency(reader.node.findChild("Uploads"));
    const refuse = (sid: string, conditions: Record<string, object>) =>
      bucket.addToResourcePolicy(
        new PolicyStatement({
          sid,
          effect: Effect.DENY,
          principals: [new AnyPrincipal()],
          actions: ["s3:PutObject"],
          resources: [bucket.arnForObjects("*")],
          conditions,
        }),
      );
    refuse("NeverOverwrite", { Null: { "s3:if-none-match": "true" } });
    // In milliseconds. The addresses themselves end sooner.
    refuse("OnlyFreshAddresses", {
      NumericGreaterThan: { "s3:signatureAge": limits.seconds * 2 * 1000 },
    });

    // Apart from the role, because the bucket comes after the function.
    new Policy(this, "ReaderRights", {
      roles: [role],
      statements: [
        new PolicyStatement({
          actions: ["s3:GetObject", "s3:DeleteObject"],
          resources: [bucket.arnForObjects("*")],
        }),
        // Without this, a file that is gone looks like a refusal.
        new PolicyStatement({
          actions: ["s3:ListBucket"],
          resources: [bucket.bucketArn],
        }),
      ],
    });
    // Signs addresses inside the Worker. Its key is made by hand.
    const signer = new User(this, "Signer");
    signer.addToPolicy(
      new PolicyStatement({
        actions: ["s3:PutObject"],
        resources: [bucket.arnForObjects("*")],
      }),
    );

    const requests = new Metric({
      namespace: "AWS/S3",
      metricName: "AllRequests",
      dimensionsMap: { BucketName: bucket.bucketName, FilterId: "all" },
      statistic: "Sum",
      period: Duration.minutes(1),
    });
    new KillSwitch(this, "KillSwitch", {
      users: [signer],
      functions: [reader],
      email: email.valueAsString,
      budgetTopic: props.budgetTopic,
      tooMuch: {
        // One replay needs three requests. A first start sends ten replays.
        Requests: { metric: requests, above: 500 },
        // Ten at once, each as slow as allowed, are 200 in this time.
        Runs: {
          metric: reader.metricInvocations({ period: Duration.minutes(5) }),
          above: 150,
        },
        // The Worker allows fewer. More means that its count is broken.
        RunsPerDay: {
          metric: reader.metricInvocations({ period: Duration.days(1) }),
          above: limits.all * 1.5,
        },
      },
    });

    const tell = (name: string, value: string) =>
      new CfnOutput(this, name, { value });
    tell(
      "Storage",
      `https://${bucket.bucketName}.s3.${this.region}.amazonaws.com`,
    );
    tell("SignerName", signer.userName);
    tell("ReaderName", reader.functionName);
  }
}
