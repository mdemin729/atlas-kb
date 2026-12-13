---
title: Deployment shells and AWS CDK helper
summary: The runnable wrappers around starter-api (Netty, servlet, AWS Lambda, Google Cloud Function, Azure Function) and the starter-aws-cdk library.
order: 50
sources:
  - starter-web-netty/build.gradle
  - starter-web-netty/src/main/resources/application.yml
  - starter-web-servlet/build.gradle
  - starter-aws-lambda/build.gradle
  - starter-gcp-function/build.gradle
  - starter-azure-function/build.gradle
  - starter-aws-cdk/src/main/java/io/micronaut/aws/cdk/function/MicronautFunction.java
---

# Deployment shells and AWS CDK helper

Each shell depends on `starter-api` and adds only a runtime. All serve the same endpoints (see [interfaces](../interfaces.md)).

| Module | Runtime | Notes |
|---|---|---|
| `starter-web-netty` | Netty server, `io.micronaut.starter.netty.Application` | `ext.publish = false`; CRaC (`micronaut-crac`), GraalVM native image `micronaut-starter` (static musl), Docker image name `micronaut-starter` (overridable with `-PdockerImageName`). Holds the production config and the `AnalyticsClient`. |
| `starter-web-servlet` | Jetty via `micronaut-servlet-engine`, WAR | `io.micronaut.starter.servlet.Application` |
| `starter-aws-lambda` | `lambda_provided` custom runtime, main class `io.micronaut.function.aws.runtime.MicronautLambdaRuntime` | Native docker build on JDK 25 |
| `starter-gcp-function` | Google Cloud Function HTTP (`io.micronaut.gcp.function.http.HttpFunction`) | Uses functions-framework invoker for local run |
| `starter-azure-function` | Azure Functions (`Function.java`) | `azurefunctions` plugin: appName `micronaut-starter`, resource group `java-functions-group`, region `westus`, Consumption plan |
| `starter-aws-cdk` | Library | `MicronautFunction.create(ApplicationType, graalVMNative, scope, id)` returns a CDK `Function.Builder`; `DEFAULT` sets the Micronaut Lambda handler, `FUNCTION` leaves the handler to the caller; runtime is `PROVIDED_AL2023` for native, else `JAVA_21` |

## Netty shell configuration (`application.yml`)

- Static resources: `/swagger/**`, `/swagger-ui/**`, `/rapidoc/**`.
- CORS enabled, GET only; allowed origin regex from env `CORS_ALLOWED_ORIGIN`, default `^http(|s):\/\/micronaut\.io$`.
- `micronaut.starter.github.clientId` / `clientSecret` from env `GITHUB_OAUTH_APP_CLIENT_ID` / `GITHUB_OAUTH_APP_CLIENT_SECRET`, `tokenPermissions: public_repo,read:user,workflow`.
- HTTP services `github-oauth` (`https://github.com`) and `github-api-v3` (`https://api.github.com`).
- `gcp.http.client.auth.patterns: /analytics/**` — calls to the analytics service are authenticated with GCP credentials (`micronaut-gcp-http-client`).
- Analytics is enabled only when `micronaut.http.services.analytics` is set; `AnalyticsClient` posts `Generated` to `/analytics/report` with header `X-API-KEY` from `micronaut.http.services.analytics.token`.

How the GitHub OAuth properties are consumed in the server was not determined from the repository (no reader of `micronaut.starter.github` was found in `starter-api`; the `github-api-v3` client lives in `starter-core`).
