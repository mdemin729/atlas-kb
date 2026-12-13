---
title: Interfaces
summary: Everything crossing the micronaut-starter boundary - Launch REST endpoints, mn CLI commands, published artifacts, and consumed GitHub, analytics and Micronaut libraries.
order: 20
sources:
  - starter-api/src/main/java/io/micronaut/starter/api/ApplicationController.java
  - starter-api/src/main/java/io/micronaut/starter/api/create/zip/ZipCreateController.java
  - starter-api/src/main/java/io/micronaut/starter/api/preview/PreviewController.java
  - starter-api/src/main/java/io/micronaut/starter/api/diff/DiffController.java
  - starter-api/src/main/java/io/micronaut/starter/api/options/SelectOptionsController.java
  - starter-web-netty/src/main/java/io/micronaut/starter/netty/analytics/AnalyticsClient.java
  - starter-web-netty/src/main/resources/application.yml
  - starter-core/src/main/java/io/micronaut/starter/client/github/v3/GitHubApiOperations.java
  - starter-cli/src/main/java/io/micronaut/starter/cli/MicronautStarter.java
  - starter-core/build.gradle
  - starter-cli/build.gradle
provides:
  - kind: package
    name: "io.micronaut.starter:micronaut-starter-core"
    note: Project generator library (features, templates, ProjectGenerator)
  - kind: service
    name: "launch.micronaut.io"
    note: Production instance of the Launch API (snapshot instance snapshot.micronaut.io)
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
    note: Returns application/zip
  - kind: http-endpoint
    name: "GET /{name}.zip"
    note: Returns application/zip; type defaults to default
  - kind: http-endpoint
    name: "GET /preview/{type}/{name}"
    note: JSON of generated files
  - kind: http-endpoint
    name: "GET /diff/{type}/{name}"
    note: Text/plain diff of whole app
  - kind: http-endpoint
    name: "GET /diff/{type}/feature/{feature}"
    note: Text diff for one feature
  - kind: http-endpoint
    name: "GET /select-options/"
  - kind: cli
    name: "mn"
    note: Micronaut CLI (create-app, create-function-app, create-cli-app, create-grpc-app, create-messaging-app, create-chatbot and code-gen commands)
consumes:
  - kind: http-endpoint
    name: "POST /analytics/report"
    note: Service id analytics, header X-API-KEY; optional
  - kind: service
    name: "analytics"
    note: Micronaut HTTP service id, enabled by micronaut.http.services.analytics
  - kind: service
    name: "github-api-v3"
    note: https://api.github.com
  - kind: service
    name: "github-oauth"
    note: https://github.com
  - kind: http-endpoint
    name: "POST /user/repos"
    note: GitHub API
  - kind: http-endpoint
    name: "PUT /repos/{owner}/{repo}/actions/secrets/{secretName}"
    note: GitHub API
  - kind: http-endpoint
    name: "GET /repos/{owner}/{repo}/actions/runs"
    note: GitHub API
  - kind: package
    name: "io.micronaut:micronaut-http-client"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
  - kind: package
    name: "com.fizzed:rocker-runtime"
  - kind: package
    name: "org.eclipse.jgit:org.eclipse.jgit"
  - kind: package
    name: "io.github.java-diff-utils:java-diff-utils"
  - kind: package
    name: "org.yaml:snakeyaml"
  - kind: package
    name: "info.picocli:picocli"
  - kind: package
    name: "io.micronaut.platform:micronaut-platform"
    note: BOM used to resolve versions
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.starter:micronaut-starter-core` | Generator library; group `projectGroup=io.micronaut.starter` | `gradle.properties`, `starter-core/build.gradle` |
| service | `launch.micronaut.io` | Production deployment of the API; `snapshot.micronaut.io` is the dev instance | `README.md` |
| http-endpoint | `GET /versions` | Instance/version info with links | `starter-api/.../ApplicationController.java:87` |
| http-endpoint | `GET /application-types` | List of `ApplicationType` (default, cli, function, grpc, messaging) | `ApplicationController.java:139` |
| http-endpoint | `GET /application-types/{type}` | Type with features and links (create, preview, self, diff) | `ApplicationController.java:159` |
| http-endpoint | `GET /application-types/{type}/features` | Features for a type, localized by request locale | `ApplicationController.java:171` |
| http-endpoint | `GET /application-types/{type}/features/{lang}` | Features filtered by language | `ApplicationController.java:189` |
| http-endpoint | `GET /create/{type}/{name}{?features,lang,build,test,javaVersion}` | Zip of generated project (201) | `starter-api/.../create/zip/ZipCreateController.java:90` |
| http-endpoint | `GET /{name}.zip{?type,features,lang,build,test}` | Same, shorthand for curl; type defaults to `default` | `ZipCreateController.java:120` |
| http-endpoint | `GET /preview/{type}/{name}{?features,lang,build,test,javaVersion}` | JSON preview of file contents | `starter-api/.../preview/PreviewController.java:81` |
| http-endpoint | `GET /diff/{type}/{name}{?features,...}` | Text diff of a whole app | `starter-api/.../diff/DiffController.java:142` |
| http-endpoint | `GET /diff/{type}/feature/{feature}{?lang,build,test,javaVersion,name}` | Diff contributed by one feature | `DiffController.java:88` |
| http-endpoint | `GET /select-options/` | Options (types, languages, build tools, tests, JDKs) for UIs | `starter-api/.../options/SelectOptionsController.java:51` |
| http-endpoint | `GET /` | Redirect to `https://micronaut.io/launch` for HTML, else plain text help (hidden from OpenAPI) | `ApplicationController.java:93` |
| static | `/swagger/**`, `/swagger-ui/**`, `/rapidoc/**` | API docs | `starter-web-netty/src/main/resources/application.yml` |
| cli | `mn` | Top-level commands `create-app`, `create-chatbot`, `create-cli-app`, `create-function-app`, `create-grpc-app`, `create-messaging-app`; context commands such as `create-controller`, `create-bean`, `create-job`, `create-test`, `feature-diff` | `starter-cli/.../MicronautStarter.java:49`, [starter-cli](components/starter-cli.md) |
| other | `micronaut-cli.yml` | File written into generated Micronaut projects, read later by `mn` | `DefaultProjectGenerator.java:84` |
| other | `MicronautFunction.create(...)` | AWS CDK helper (library `starter-aws-cdk`) | `starter-aws-cdk/.../MicronautFunction.java:42` |

CORS: only `GET` is allowed, origin from `CORS_ALLOWED_ORIGIN` (default `micronaut.io`).

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `analytics` | Optional Micronaut HTTP service; `POST /analytics/report` with `Generated` body, `X-API-KEY` from `micronaut.http.services.analytics.token`; GCP-authenticated via `gcp.http.client.auth.patterns` | `starter-web-netty/.../AnalyticsClient.java` |
| service | `github-api-v3` | `https://api.github.com`: `POST /user/repos`, `GET /repos/{owner}/{repo}`, `GET /user`, `PUT /repos/{owner}/{repo}/actions/secrets/{secretName}`, `GET .../actions/secrets/public-key`, `GET .../actions/runs[/{runId}]` | `starter-core/.../client/github/v3/GitHubApiOperations.java`, `application.yml` |
| service | `github-oauth` | `https://github.com`, configured; usage in code not determined | `application.yml` |
| config | `GITHUB_OAUTH_APP_CLIENT_ID`, `GITHUB_OAUTH_APP_CLIENT_SECRET`, `CORS_ALLOWED_ORIGIN`, `HOSTNAME` | Environment variables (names only) | `application.yml`, `StarterConfiguration.java` |
| config | `micronaut.starter.url`, `.path`, `.redirect-uri`, `micronaut.http.services.analytics.*` | Application properties | `StarterConfiguration.java`, `AnalyticsClient.java` |
| package | `io.micronaut:micronaut-http-client`, `io.micronaut.serde:micronaut-serde-jackson`, `com.fizzed:rocker-runtime`, `org.eclipse.jgit:org.eclipse.jgit`, `io.github.java-diff-utils:java-diff-utils`, `org.yaml:snakeyaml` | Core runtime libraries | `starter-core/build.gradle` |
| package | `info.picocli:picocli`, `info.picocli:picocli-shell-jline3`, `org.shredzone.acme4j:acme4j-client` | CLI libraries | `starter-cli/build.gradle` |
| package | `io.micronaut.gcp:micronaut-gcp-http-client`, `io.micronaut.crac:micronaut-crac` | Netty shell | `starter-web-netty/build.gradle` |
| package | `io.micronaut.platform:micronaut-platform` | BOM at `micronautVersion` | `starter-core/build.gradle` |

No database, queue or topic is used by this repository. Generated projects reference many external libraries, but those are template output, not dependencies of the generator.
