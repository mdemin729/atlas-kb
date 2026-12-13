---
title: Lambda events serde
summary: aws-lambda-events-serde supplies Micronaut Serde serializers/deserializers for AWS Lambda event classes so they work without reflection in native images.
order: 60
sources:
  - aws-lambda-events-serde/build.gradle.kts
  - aws-lambda-events-serde/src/main/java/io/micronaut/aws/lambda/events/serde/APIGatewayProxyRequestEventSerde.java
---

# Lambda events serde

`aws-lambda-events-serde` contains one `*Serde` class per event type from `com.amazonaws:aws-lambda-java-events` in package `io.micronaut.aws.lambda.events.serde` (about 260 Java files in total): API Gateway v1/v2/WebSocket, ALB, Cognito user pool triggers, DynamoDB, CloudFront, CloudWatch Logs, CodeCommit, Config, Connect, IoT button, IAM policy responses, ActiveMQ, AppSync authorizer, CloudFormation custom resources and others, plus `JodaDateTimeSerde`.

Build (`aws-lambda-events-serde/build.gradle.kts`): the Micronaut Serde annotation processor runs at compile time, `micronaut-serde-api` and the managed `aws-lambda-events` are `api` dependencies, and `aws-lambda-java-serialization` is an implementation dependency. Test suites `test-suite-aws-lambda-events*` compare behaviour with plain Jackson databind and with serde.

Purpose: these types are third-party classes that Micronaut cannot introspect at build time, so hand-written serdes provide ahead-of-time (de)serialization. The user guide topic is `src/main/docs/guide/lambda/eventsLambdaSerde.adoc`.

Related: [Lambda functions](lambda-functions.md).
