---
title: Interfaces
summary: Everything crossing the repository boundary - Launch REST endpoints, published Maven artifacts, the mn CLI, deployed services, and consumed analytics/GitHub/ACME services, libraries and configuration.
order: 20
sources:
  - starter-api/src/main/java/io/micronaut/starter/api/ApplicationController.java
  - starter-api/src/main/java/io/micronaut/starter/api/create/zip/ZipCreateController.java
  - starter-api/src/main/java/io/micronaut/starter/api/preview/PreviewController.java
  - starter-api/src/main/java/io/micronaut/starter/api/diff/DiffController.java
  - starter-api/src/main/java/io/micronaut/starter/api/options/SelectOptionsController.java
  - starter-web-netty/src/main/java/io/micronaut/starter/netty/analytics/AnalyticsClient.java
  - starter-web-netty/src/main/resources/application.yml
  - starter-core/src/main/java/io/micronaut/starter/client/github/v3/GitHubApiClient.java
  - starter-core/src/main/java/io/micronaut/starter/client/github/v3/GitHubApiOperations.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/feature/acme/AcmeServerOption.java
  - starter-core/build.gradle
  - starter-api/build.gradle
  - starter-cli/build.gradle
  - .github/workflows/release.yml
provides:
  - kind: package
    name: "io.micronaut.starter:micronaut-starter-core"
    note: Project generator engine
  - kind: package
    name: "io.micronaut.starter:micronaut-starter-aws-cdk"
    note: CDK helpers used by generated infrastructure projects
  - kind: package
    name: "io.micronaut.starter:micronaut-starter-api"
    note: Launch controllers; artifact id inferred from the build-plugin naming convention
  - kind: http-endpoint
    name: "GET /"
    note: Redirect to the Launch UI or plain-text API description
  - kind: http-endpoint
    name: "GET /versions"
  - kind: http-endpoint
    name: "GET /application-types"
  - kind: http-endpoint
    name: "GET /application-types/{type}"
  - kind: http-endpoint
    name: "GET /application-types/{type}/features"
  - kind: http-endpoint
    name: "GET /application-types/{type}/features/{lang}"
  - kind: http-endpoint
    name: "GET /create/{type}/{name}"
    note: Streams the generated project as application/zip
  - kind: http-endpoint
    name: "GET /{name}.zip"
    note: Shortcut ZIP download, type defaults to default
  - kind: http-endpoint
    name: "GET /preview/{type}/{name}"
  - kind: http-endpoint
    name: "GET /diff/{type}/feature/{feature}"
  - kind: http-endpoint
    name: "GET /diff/{type}/{name}"
  - kind: http-endpoint
    name: "GET /select-options/"
  - kind: cli
    name: "mn"
    note: Micronaut CLI, create-app and code-generation commands
  - kind: service
    name: "micronaut-starter"
    note: Docker image of starter-web-netty and Cloud Run / Azure app name
  - kind: service
    name: "launch.micronaut.io"
    note: Production Launch API host
  - kind: service
    name: "snapshot.micronaut.io"
    note: Snapshot Launch API host
  - kind: service
    name: "micronaut-starter-snapshot"
    note: AWS Lambda function deployed from starter-aws-lambda
consumes:
  - kind: service
    name: "analytics"
    note: Declarative HTTP client id; URL and token from configuration
  - kind: http-endpoint
    name: "POST /analytics/report"
    note: Called once per generated ZIP with the Generated payload
  - kind: service
    name: "github-api-v3"
    note: GitHub API client id (https://api.github.com); configured, no production caller
  - kind: service
    name: "acme-v02.api.letsencrypt.org"
    note: ACME server used by mn create-acme-account and related commands
  - kind: package
    name: "io.micronaut.platform:micronaut-platform"
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.micronaut:micronaut-http-client"
  - kind: package
    name: "io.micronaut:micronaut-jackson-databind"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-annotations"
  - kind: package
    name: "io.micronaut.testresources:micronaut-test-resources-build-tools"
  - kind: package
    name: "io.micronaut.gcp:micronaut-gcp-http-client"
  - kind: package
    name: "io.micronaut.gcp:micronaut-gcp-function-http"
  - kind: package
    name: "io.micronaut.crac:micronaut-crac"
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-engine"
  - kind: package
    name: "io.micronaut.azure:micronaut-azure-function-http"
  - kind: package
    name: "com.microsoft.azure.functions:azure-functions-java-library"
  - kind: package
    name: "com.fizzed:rocker-runtime"
  - kind: package
    name: "com.fasterxml.jackson.core:jackson-annotations"
  - kind: package
    name: "io.github.java-diff-utils:java-diff-utils"
  - kind: package
    name: "org.eclipse.jgit:org.eclipse.jgit"
  - kind: package
    name: "org.yaml:snakeyaml"
  - kind: package
    name: "com.typesafe:config"
  - kind: package
    name: "org.apache.commons:commons-compress"
  - kind: package
    name: "info.picocli:picocli"
  - kind: package
    name: "info.picocli:picocli-shell-jline3"
  - kind: package
    name: "org.jline:jline"
  - kind: package
    name: "org.fusesource.jansi:jansi"
  - kind: package
    name: "org.shredzone.acme4j:acme4j-client"
  - kind: package
    name: "org.shredzone.acme4j:acme4j-utils"
  - kind: package
    name: "software.amazon.awscdk:aws-cdk-lib"
  - kind: package
    name: "ch.qos.logback:logback-classic"
  - kind: package
    name: "org.slf4j:slf4j-nop"
---

# Interfaces

This page lists what other systems can depend on (Provides) and what this repository needs at run time (Consumes). The Launch UI (`micronaut-projects/micronaut-starter-ui`) is the main consumer of the HTTP API; generated projects are consumers of `micronaut-starter-aws-cdk`.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.starter:micronaut-starter-core` | Generator engine library, group `io.micronaut.starter` (`gradle.properties` `projectGroup`) | `README.md`, `src/main/docs/guide/starterImpls.adoc`, `starter-core/build.gradle` |
| package | `io.micronaut.starter:micronaut-starter-aws-cdk` | `MicronautFunction`, `MicronautFunctionFile` for CDK apps; generated `aws-cdk` projects depend on it | `starter-aws-cdk/build.gradle.kts`, `gradle/templates.versions.toml`, `starter-core/src/main/java/io/micronaut/starter/feature/aws/Cdk.java` |
| package | `io.micronaut.starter:micronaut-starter-api` | Controllers and DTOs; module applies the published-module plugin. Artifact id not written out in the repo (inferred) | `starter-api/build.gradle`, `buildSrc/src/main/groovy/io.micronaut.internal.build.starter-openapi-module.gradle` |
| package | CLI module `micronaut-cli` | Published module (applies `published-module`); Maven coordinates not determined from the repository | `buildSrc/src/main/groovy/io.micronaut.internal.build.starter-cli-module.gradle` |
| http-endpoint | `GET /` | Redirect to `micronaut.starter.redirect-uri` for HTML clients, otherwise text description; hidden from OpenAPI | `starter-api/src/main/java/io/micronaut/starter/api/ApplicationController.java:94` |
| http-endpoint | `GET /versions` | `VersionDTO` | `ApplicationController.java:87` |
| http-endpoint | `GET /application-types` | List of application types with links | `ApplicationController.java:139` |
| http-endpoint | `GET /application-types/{type}` | One type incl. features | `ApplicationController.java:159` |
| http-endpoint | `GET /application-types/{type}/features` | Features of a type | `ApplicationController.java:171` |
| http-endpoint | `GET /application-types/{type}/features/{lang}` | Features filtered by language | `ApplicationController.java:189` |
| http-endpoint | `GET /create/{type}/{name}` | Query `features, lang, build, test, javaVersion`; 201 `application/zip` | `starter-api/src/main/java/io/micronaut/starter/api/create/zip/ZipCreateController.java:90` |
| http-endpoint | `GET /{name}.zip` | Query `type, features, lang, build, test`; ZIP | `ZipCreateController.java:120` |
| http-endpoint | `GET /preview/{type}/{name}` | JSON map of generated files | `starter-api/src/main/java/io/micronaut/starter/api/preview/PreviewController.java:81` |
| http-endpoint | `GET /diff/{type}/feature/{feature}` | Text diff for a single feature | `starter-api/src/main/java/io/micronaut/starter/api/diff/DiffController.java:88` |
| http-endpoint | `GET /diff/{type}/{name}` | Text diff for a feature set | `DiffController.java:142` |
| http-endpoint | `GET /select-options/` | Select options and defaults | `starter-api/src/main/java/io/micronaut/starter/api/options/SelectOptionsController.java:51` |
| http-endpoint | Static `/swagger/**`, `/swagger-ui/**`, `/rapidoc/**` (+ `/redoc/**`, `/openapi-explorer/**` in servlet/Lambda) | OpenAPI document and viewers | `starter-web-netty/src/main/resources/application.yml`, `starter-web-servlet/src/main/resources/application.properties` |
| cli | `mn` | `create-app`, `create-cli-app`, `create-function-app`, `create-grpc-app`, `create-messaging-app`, `create`, `create-chatbot`, `create-aws-lambda`, plus project code-gen commands | `starter-cli/src/main/java/io/micronaut/starter/cli/MicronautStarter.java:49`, `starter-cli/build.gradle` |
| service | `micronaut-starter` | Docker image name of `starter-web-netty`; Azure function app name; Cloud Run services `micronaut-starter-latest`, `micronaut-starter-<version>` | `starter-web-netty/build.gradle`, `starter-azure-function/build.gradle`, `.github/workflows/release.yml` |
| service | `launch.micronaut.io` | Production host (`HOSTNAME` env on Cloud Run) | `.github/workflows/release.yml`, `README.md` |
| service | `snapshot.micronaut.io` | Snapshot host | `.github/workflows/gcr-snapshot.yml`, `README.md` |
| service | `micronaut-starter-snapshot` | AWS Lambda function | `.github/workflows/aws-lambda-snapshot.yml` |
| other | Azure function `MicronautStarterTrigger` | HTTP trigger, route `{*route}`, GET/POST, anonymous | `starter-azure-function/src/main/java/io/micronaut/starter/azure/Function.java` |
| other | Release assets `mn-{linux-amd64,darwin-amd64,darwin-aarch64,win-amd64}-v<ver>.zip`, SDKMAN! candidate `micronaut`, Homebrew cask `micronaut`, Chocolatey package `micronaut` | CLI distribution channels | `.github/workflows/release.yml`, `starter-cli/build.gradle`, `chocolatey/micronaut.nuspec` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `analytics` | `@Client("analytics")`, active only if `micronaut.http.services.analytics` is configured; sends header `X-API-KEY` from `micronaut.http.services.analytics.token`; requests to `/analytics/**` get a GCP identity token | `starter-web-netty/src/main/java/io/micronaut/starter/netty/analytics/AnalyticsClient.java`, `starter-web-netty/src/main/resources/application.yml` |
| http-endpoint | `POST /analytics/report` | Body: `Generated` (type, language, buildTool, testFramework, jdkVersion, selectedFeatures, micronautVersion) | `AnalyticsClient.java:38`, `starter-core/src/main/java/io/micronaut/starter/analytics/Generated.java` |
| service | `github-api-v3` (`https://api.github.com`) | `GitHubApiClient`: `POST /user/repos`, `GET/DELETE /repos/{owner}/{repo}`, `GET /user`, Actions secrets and workflow runs. Enabled in the Netty shell but no production code calls it | `starter-core/src/main/java/io/micronaut/starter/client/github/v3/GitHubApiClient.java`, `GitHubApiOperations.java` |
| service | `github-oauth` (`https://github.com`) | Service URL defined; no client found | `starter-web-netty/src/main/resources/application.yml` |
| service | `acme-v02.api.letsencrypt.org` / `acme-staging-v02.api.letsencrypt.org` | ACME directory URLs for CLI ACME commands; any URL via `-u` | `starter-cli/src/main/java/io/micronaut/starter/cli/feature/acme/AcmeServerOption.java` |
| package | Micronaut: `micronaut-platform`, `micronaut-inject`, `micronaut-http`, `micronaut-http-client`, `micronaut-jackson-databind`, `micronaut-serde-jackson`, `micronaut-validation`, `micronaut-reactor`, `micronaut-openapi-annotations`, `micronaut-test-resources-build-tools`, `micronaut-gcp-http-client`, `micronaut-gcp-function-http`, `micronaut-crac`, `micronaut-servlet-engine`, `micronaut-azure-function-http` | Runtime libraries | `starter-core/build.gradle`, `starter-api/build.gradle`, shell `build.gradle` files |
| package | `com.fizzed:rocker-runtime`, `jackson-annotations`, `java-diff-utils`, `org.eclipse.jgit`, `snakeyaml`, `com.typesafe:config`, `commons-compress` | Core runtime libraries | `starter-core/build.gradle` |
| package | `picocli`, `picocli-shell-jline3`, `jline`, `jansi`, `acme4j-client`, `acme4j-utils`, `slf4j-nop` | CLI runtime libraries | `starter-cli/build.gradle` |
| package | `software.amazon.awscdk:aws-cdk-lib`, `com.microsoft.azure.functions:azure-functions-java-library`, `logback-classic` | CDK library, Azure functions, logging | `starter-aws-cdk/build.gradle.kts`, `starter-azure-function/build.gradle` |
| config | `HOSTNAME` | Default base URL `https://{HOSTNAME}` for API links | `starter-api/src/main/java/io/micronaut/starter/api/StarterConfiguration.java` |
| config | `micronaut.starter.url`, `micronaut.starter.path`, `micronaut.starter.redirect-uri` | Link base and browser redirect (default `https://micronaut.io/launch`) | `StarterConfiguration.java` |
| config | `CORS_ALLOWED_ORIGIN` | CORS origin regex, default `^http(|s)://micronaut\.io$` | `starter-web-netty/src/main/resources/application.yml` |
| config | `micronaut.http.services.analytics.url`, `micronaut.http.services.analytics.token` | Analytics endpoint and API key (values not in repo) | `AnalyticsClient.java`, `ReportAnalyticsSpec.groovy` |
| config | `GITHUB_OAUTH_APP_CLIENT_ID`, `GITHUB_OAUTH_APP_CLIENT_SECRET` | Mapped to `micronaut.starter.github.*`; set on Cloud Run, unused by code | `application.yml`, `.github/workflows/release.yml` |
| config | CI secrets: `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_*`, `GCLOUD_*`, `AWS_*`, `GVM_SDKVENDOR_KEY/TOKEN`, `CHOCOLATEY_API_KEY`, `GH_TOKEN`, `GRADLE_ENTERPRISE_*` | Publishing and deployment credentials (names only) | `.github/workflows/*.yml` |
