---
title: Runtime shells for the Launch API
summary: The five deployable packagings of starter-api - Netty server (Cloud Run, Docker image micronaut-starter), Servlet/Jetty, AWS Lambda, Azure Functions and Google Cloud Functions - and their configuration.
order: 60
sources:
  - starter-web-netty/build.gradle
  - starter-web-netty/src/main/resources/application.yml
  - starter-web-netty/src/main/java/io/micronaut/starter/netty/analytics/AnalyticsClient.java
  - starter-web-netty/README.md
  - starter-web-servlet/build.gradle
  - starter-aws-lambda/build.gradle
  - starter-azure-function/build.gradle
  - starter-azure-function/src/main/java/io/micronaut/starter/azure/Function.java
  - starter-gcp-function/build.gradle
  - docker-compose.yml
  - .github/workflows/gcr-snapshot.yml
  - .github/workflows/aws-lambda-snapshot.yml
  - .github/workflows/gcf-snapshot.yml
  - .github/workflows/azure-function-snapshot.yml
---

# Runtime shells for the Launch API

Each shell is a tiny Gradle module that depends on `:starter-api` and adds only an entry point, runtime dependencies and configuration. The controllers are identical everywhere (see [starter-api](starter-api.md)).

| Module | Runtime | Entry point | Deployed by CI as |
|---|---|---|---|
| `starter-web-netty` | Micronaut Netty HTTP server (`micronaut { runtime "netty" }`) + CRaC | `io.micronaut.starter.netty.Application` | Cloud Run services `micronaut-starter-latest` and `micronaut-starter-{version}` (release) and the snapshot service (name from secret `GCLOUD_SNAPSHOT_APP_NAME`) |
| `starter-web-servlet` | Servlet engine (`micronaut-servlet-engine`); Jetty only as `developmentOnly` | `io.micronaut.starter.servlet.Application`; also builds a WAR (`war` plugin) | not deployed by any workflow |
| `starter-aws-lambda` | `runtime("lambda_provided")`, GraalVM native | `io.micronaut.function.aws.runtime.MicronautLambdaRuntime` | Lambda function `micronaut-starter-snapshot` |
| `starter-azure-function` | Azure Functions (`micronaut-azure-function-http`) | `io.micronaut.starter.azure.Function` – function `MicronautStarterTrigger`, route `{*route}`, GET/POST, anonymous | Function app `micronaut-starter` (only from branch `azure-function-deploy`) |
| `starter-gcp-function` | Google Cloud Functions gen2 (`micronaut-gcp-function-http`) | `io.micronaut.gcp.function.http.HttpFunction` | Cloud Function named by secret `GCLOUD_SNAPSHOT_FUNCTION_NAME`, runtime `java25` |

## starter-web-netty (production)

This is the module behind `launch.micronaut.io` and `snapshot.micronaut.io`.

### Build and image
- Shadow JAR, CRaC plugin and Micronaut application plugin (`starter-web-netty/build.gradle`).
- `dockerBuild` / `dockerBuildNative` image name defaults to `micronaut-starter`, overridable with `-PdockerImageName=...`; CI pushes `gcr.io/<project>/micronaut-starter:<version>`.
- Native binary `micronaut-starter`, built `--static --libc=musl`; native Dockerfile base `ghcr.io/graalvm/jdk:ol8-java17-22.3.2`.
- `ext.publish = false`: not published to Maven.

### Configuration (`starter-web-netty/src/main/resources/application.yml`)

| Key | Value / source | Purpose |
|---|---|---|
| `micronaut.router.static-resources.{swagger,swagger-ui,rapidoc}` | `classpath:META-INF/swagger...` | Serve generated OpenAPI and its UIs |
| `micronaut.server.cors.configurations.web.allowed-origins-regex` | `${CORS_ALLOWED_ORIGIN}` defaulting to `^http(|s)://micronaut\.io$` | Lets the Launch UI on micronaut.io call the API; `GET` only |
| `micronaut.starter.github.clientId` / `clientSecret` | `${GITHUB_OAUTH_APP_CLIENT_ID}` / `${GITHUB_OAUTH_APP_CLIENT_SECRET}` | GitHub OAuth app credentials; `tokenPermissions: public_repo,read:user,workflow`. **No code in this repository reads `micronaut.starter.github.*`** — apparently left over from a removed "push to GitHub" feature. |
| `micronaut.http.services.github-oauth.url` | `https://github.com` | Service definition; no client in the repository uses id `github-oauth` |
| `micronaut.http.services.github-api-v3.url` | `https://api.github.com` | Activates `GitHubApiClient` from `starter-core` (`@Requires(property = "micronaut.http.services.github-api-v3")`); no production caller found |
| `gcp.http.client.auth.patterns` | `/analytics/**` | `micronaut-gcp-http-client` attaches a Google identity token to outgoing requests to `/analytics/**`, i.e. the analytics service is expected to be an authenticated Google Cloud service |
| `HOSTNAME` (env) | set by CI to `launch.micronaut.io` or `snapshot.micronaut.io` | Default for `micronaut.starter.url` (hypermedia links) |

### Analytics client
`AnalyticsClient` (`starter-web-netty/src/main/java/io/micronaut/starter/netty/analytics/AnalyticsClient.java`) is a declarative client `@Client("analytics")` that implements `AnalyticsOperations` and sends `POST /analytics/report` with the `Generated` JSON body and header `X-API-KEY: ${micronaut.http.services.analytics.token}`. It is only active when `micronaut.http.services.analytics` is configured (`@Requires(property = ...)`). Neither the URL nor the token is in the repository; the tests set `micronaut.http.services.analytics.url` explicitly (`starter-web-netty/src/test/groovy/io/micronaut/starter/netty/ReportAnalyticsSpec.groovy`). The analytics service itself lives outside this repository.

### Local run
```bash
./gradlew clean starter-web-netty:run              # http://localhost:8080/application-types
export CORS_ALLOWED_ORIGIN=https://localhost:3000  # when running the UI locally
```
`docker-compose.yml` runs the `micronaut-starter` image on port 8080 next to a `postgres` container and sets `DATASOURCES_DEFAULT_*` variables. No datasource configuration or JDBC dependency exists in the current shells, so the Postgres container appears unused by present code.

## starter-web-servlet
Plain Micronaut on the servlet engine, Jackson databind instead of serde, OpenAPI static resources including `/redoc/**` and `/openapi-explorer/**` (`starter-web-servlet/src/main/resources/application.properties`). Tests run on Jetty (`micronaut-http-server-jetty`).

## starter-aws-lambda
Uses the `lambda_provided` runtime: a GraalVM native executable named `application` with the custom runtime `MicronautLambdaRuntime`. The native Dockerfile targets JDK 25 and passes Netty allocator flags. CI builds `buildNativeLambda` and uploads `function.zip` to the Lambda function `micronaut-starter-snapshot` (`.github/workflows/aws-lambda-snapshot.yml`). No API Gateway or Function URL configuration is in the repository.

## starter-azure-function
`Function extends AzureHttpFunction` and forwards every route to the Micronaut router. Gradle plugin `com.microsoft.azure.azurefunctions` targets resource group `java-functions-group`, app `micronaut-starter`, Consumption tier, region `westus`, Windows runtime (`starter-azure-function/build.gradle`). `host.json` and `local.settings.json` are in the module root.

## starter-gcp-function
Shadow JAR with main class `io.micronaut.gcp.function.http.HttpFunction`; the Functions Framework API is `compileOnly` / `developmentOnly`, and an `invoker` configuration pulls `java-function-invoker:1.4.3` for local runs. Deployed with `gcloud functions deploy ... --gen2 --runtime java25 --entry-point io.micronaut.gcp.function.http.HttpFunction` (`.github/workflows/gcf-snapshot.yml`).
