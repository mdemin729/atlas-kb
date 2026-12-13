---
title: starter-api (Launch HTTP API)
summary: The Micronaut Launch REST API - controllers for application types, features, ZIP creation, preview, diff and select options, plus the analytics event hook and StarterConfiguration.
order: 50
sources:
  - starter-api/build.gradle
  - starter-api/src/main/java/io/micronaut/starter/api/ApplicationController.java
  - starter-api/src/main/java/io/micronaut/starter/api/create/AbstractCreateController.java
  - starter-api/src/main/java/io/micronaut/starter/api/create/zip/ZipCreateController.java
  - starter-api/src/main/java/io/micronaut/starter/api/preview/PreviewController.java
  - starter-api/src/main/java/io/micronaut/starter/api/diff/DiffController.java
  - starter-api/src/main/java/io/micronaut/starter/api/options/SelectOptionsController.java
  - starter-api/src/main/java/io/micronaut/starter/api/FeatureService.java
  - starter-api/src/main/java/io/micronaut/starter/api/StarterConfiguration.java
  - starter-api/src/main/java/io/micronaut/starter/api/analytics/GenerationListener.java
  - starter-api/src/main/java/io/micronaut/starter/api/UserAgentParser.java
---

# starter-api (Launch HTTP API)

`starter-api` contains the runtime-independent Micronaut controllers that make up the Micronaut Launch API (production `https://launch.micronaut.io`, snapshot `https://snapshot.micronaut.io`, per `README.md`). It is a library: a runtime shell (see [Runtime shells](runtime-shells.md)) adds the HTTP server or function adapter. It depends on `starter-core` (`api` scope), `micronaut-http`, `micronaut-http-client`, `micronaut-validation`, `micronaut-serde-jackson` and `micronaut-reactor`, and uses `micronaut-openapi` at compile time to emit the OpenAPI document (`starter-api/build.gradle`). The OpenAPI title is "Micronaut Launch" and the version comes from `${api.version}` (`ApplicationController`).

## Endpoints

All endpoints are `GET`. Query parameters that are absent fall back to the language defaults described in [starter-core](starter-core.md).

| Route | Controller | Produces | Behaviour |
|---|---|---|---|
| `/` | `ApplicationController.redirectToUi` (hidden from OpenAPI) | `text/plain`, `text/html` | If the client accepts `text/html` and `micronaut.starter.redirect-uri` is set (default `https://micronaut.io/launch`), 308 permanent redirect; otherwise a plain-text usage description rendered from the `starterApi` Rocker template. |
| `/versions` | `ApplicationController.getInfo` | JSON | `VersionDTO` with a self link. |
| `/application-types` | `ApplicationController.list` | JSON | All `ApplicationType`s with `create`, `preview` and `self` links. |
| `/application-types/{type}` | `ApplicationController.getType` | JSON | One type including its features; each feature carries a `diff` link to `/diff/{type}/feature/{name}`. |
| `/application-types/{type}/features` | `ApplicationController.features` | JSON | Visible features of the type (`FeatureService`). |
| `/application-types/{type}/features/{lang}` | `ApplicationController.featuresByLanguage` | JSON | Same, filtered by `supports(language)`. |
| `/create/{type}/{name}{?features,lang,build,test,javaVersion}` | `ZipCreateController.createApp` | `application/zip` | Generates the project and streams a ZIP; status 201 with `Content-Disposition: attachment; filename={name}.zip`. Name must match `[\w\d-_\.]+`. |
| `/{name}.zip{?type,features,lang,build,test}` | `ZipCreateController.createZip` | `application/zip` | Shortcut, `type` defaults to `default`; name must match `[\w\d-_]+` (no dots). Used by `curl https://launch.micronaut.io/demo.zip`. |
| `/preview/{type}/{name}{?features,lang,build,test,javaVersion}` | `PreviewController.previewApp` | JSON | `PreviewDTO`: map of file path to file content, plus `create` and `self` links. |
| `/diff/{type}/feature/{feature}{?lang,build,test,javaVersion,name}` | `DiffController.diffFeature` | `text/plain` | Unified diff of what one feature adds to a base project (default project name `example`). |
| `/diff/{type}/{name}{?features,lang,build,test,javaVersion}` | `DiffController.diffApp` | `text/plain` | Diff for a whole feature set. |
| `/select-options/` | `SelectOptionsController.selectOptions` | JSON | Options and defaults for type, JDK, language, build and test selectors, labels localised from `select_options.properties`. |

The runtime shells additionally serve OpenAPI views as static resources at `/swagger/**`, `/swagger-ui/**`, `/rapidoc/**` (and `/redoc/**`, `/openapi-explorer/**` in the servlet and Lambda shells).

### Request parameters

- `type` — `ApplicationType` lower-case name: `default`, `cli`, `function`, `grpc`, `messaging`.
- `lang` — `Language` (`java`, `groovy`, `kotlin`, `python`; exact accepted spellings are handled by Micronaut enum conversion, not traced further).
- `build` — `BuildTool` (`gradle`, `gradle_kotlin`, `maven`, `pyronaut`).
- `test` — API-level `TestFramework` (`starter-api/src/main/java/io/micronaut/starter/api/TestFramework.java`) mapped via `toTestFramework()`.
- `javaVersion` — `JdkVersion`, converted by `JdkVersionTypeConverter`; default `MicronautJdkVersionConfiguration.DEFAULT_OPTION` (`JDK_25`).
- `features` — repeated or comma-separated list of feature names.
- `User-Agent` header — parsed by `UserAgentParser` into `WINDOWS`/`MACOS`/`LINUX`/`SOLARIS`; features may use the OS (e.g. for platform-specific files).

### Errors

| Condition | Result |
|---|---|
| Invalid project name (`NameUtils.parse` throws) | 400 `Invalid project name: ...` |
| Unknown feature, invalid combination (validators throw `IllegalArgumentException`) | 400 with the validator message |
| Failure while streaming the ZIP | logged; `IOException` thrown inside `Writable.writeTo` (the response is already committed with 201) |
| Diff generation failure | 500 `Could not produce diff: ...` |

## Internal structure

| Package | Content |
|---|---|
| `io.micronaut.starter.api` | `ApplicationController`, `FeatureService`/`FeatureOperations`, DTOs (`ApplicationTypeDTO`, `FeatureDTO`, `LinkDTO`, ...), `Relationship` link names, `RequestInfo`, `StarterConfiguration`, `UserAgentParser` |
| `api.bind` | `RequestInfoArgumentBinder` — builds `RequestInfo` (server URL, path, locale, user agent) for controller parameters |
| `api.create` / `api.create.zip` | `AbstractCreateController` (context creation + event publishing) and `ZipCreateController` |
| `api.preview`, `api.diff`, `api.options` | Preview, diff and select-options controllers |
| `api.event` | `ApplicationGeneratingEvent` (source = `GeneratorContext`) |
| `api.analytics` | `AnalyticsOperations` interface and `GenerationListener` |

`*Operations` interfaces (`ApplicationTypeOperations`, `ZipCreateOperation`, `PreviewOperations`, `DiffOperations`, `SelectOptionsOperations`) carry the OpenAPI documentation and can be used to build declarative clients.

## Hypermedia links

`RequestInfo` computes absolute links from the server URL. `StarterConfiguration` (prefix `micronaut.starter`) supplies `url`, `path` and `redirect-uri`; if the `HOSTNAME` environment variable is set, the default `url` becomes `https://{HOSTNAME}`. That is why the Cloud Run deployments set `HOSTNAME=launch.micronaut.io` / `snapshot.micronaut.io` (`.github/workflows/release.yml`, `.github/workflows/gcr-snapshot.yml`).

## Analytics hook

`AbstractCreateController.createProjectGeneratorContext` publishes an `ApplicationGeneratingEvent` for every ZIP creation (preview and diff do not publish). Publishing errors are logged and swallowed. `GenerationListener` exists only when an `AnalyticsOperations` bean exists (`@Requires(beans = AnalyticsOperations.class)`); it converts the context into a `Generated` payload (type, language, build tool, test framework, JDK version, selected features, Micronaut version) and calls `applicationGenerated` asynchronously, logging failures. The only `AnalyticsOperations` implementation in the repository is `AnalyticsClient` in `starter-web-netty`, described in [Runtime shells](runtime-shells.md).

## Concurrency

`ZipCreateController` is annotated `@ExecuteOn(TaskExecutors.BLOCKING)`; generation runs off the event loop and the ZIP is written directly into the response output stream by a `Writable`, so the full archive is never buffered in memory.
