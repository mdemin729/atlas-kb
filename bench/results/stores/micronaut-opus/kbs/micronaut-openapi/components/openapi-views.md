---
title: OpenAPI views (Swagger UI, Redoc, RapiDoc, Scalar, OpenAPI Explorer)
summary: How micronaut.openapi.views.spec turns on HTML documentation views, where they are rendered, how the spec URL is computed, and which JS assets are bundled or loaded from CDNs.
order: 40
sources:
  - openapi/src/main/java/io/micronaut/openapi/view/OpenApiViewConfig.java
  - openapi/src/main/java/io/micronaut/openapi/view/SwaggerUIConfig.java
  - openapi/src/main/resources/templates
  - openapi/build.gradle.kts
  - src/main/docs/guide/openApiViews.adoc
  - src/main/docs/guide/exposingSwaggerOutput.adoc
---

# OpenAPI views

The processor can also produce static HTML pages that render the generated spec. These pages are written during compilation like the spec itself. Serving them over HTTP is up to the application.

## Enabling views

Views are off by default. They are configured by one comma-separated key/value string in `micronaut.openapi.views.spec`. The same keys may also appear in `openapi.properties`; values from the spec string win (`OpenApiViewConfig.fromSpecification`, `OpenApiViewConfig.java:166`).

```
-Dmicronaut.openapi.views.spec=redoc.enabled=true,rapidoc.enabled=true,openapi-explorer.enabled=true,swagger-ui.enabled=true,swagger-ui.theme=flattop
```

| Key | Renderer | Config class | Template dir |
|---|---|---|---|
| `swagger-ui.enabled` | Swagger UI | `SwaggerUIConfig` | `templates/swagger-ui` (plus `oauth2-redirect.html` and `theme/*.css`) |
| `redoc.enabled` | Redoc | `RedocConfig` | `templates/redoc` |
| `rapidoc.enabled` | RapiDoc | `RapidocConfig` | `templates/rapidoc` |
| `openapi-explorer.enabled` | OpenAPI Explorer | `OpenApiExplorerConfig` | `templates/openapi-explorer` |
| `scalar.enabled` | Scalar | `ScalarConfig` | `templates/scalar` |
| `rapipdf.*` | RapiPDF (PDF button, attached to each view) | `RapiPDFConfig` | `templates/rapipdf` |
| `mapping.path` | URL segment under which the spec is served | — | default `swagger` (`DEFAULT_SPEC_MAPPING_PATH`) |

Every renderer accepts further `<renderer>.<option>` keys, which are parsed by its config class (for example `swagger-ui.theme`, or OAuth2 options that also emit `oauth2-redirect.html`).

## Output location

`OpenApiApplicationVisitor.generateViews` (`OpenApiApplicationVisitor.java:984`) writes the views to one of two places:

- **Default:** through `renderMetaInf(context, "swagger/views", ...)` as generated `META-INF` resources. The result is `META-INF/swagger/views/<renderer>/index.html` plus `res/`. These are registered for native-image.
- **`micronaut.openapi.views.dest.dir`:** to that directory on disk, through `render(Path, ...)`.

If several group/version documents exist, the views receive the whole `openApiInfos` map, so the UIs can switch between documents.

## Spec URL computation

`getSpecURL` (`OpenApiViewConfig.java:552`) builds the URL that a view fetches. Concatenated in order:

1. `micronaut.openapi.server.context.path`
2. `micronaut.server.context-path` (read from config through `ConfigUtils.getServerContextPath`)
3. `mapping.path` (default `swagger`)
4. the generated spec file name

A per-renderer `spec.url` overrides the result. The guide sections `serverContext/*.adoc` describe run-time alternatives: a URL parameter, or a filter that sets a cookie (examples in `docs-examples/example-java/.../filters/`).

## Serving the files

None of this repository's code registers HTTP routes. The application has to expose the generated resources with static-resource mappings, for example (`src/main/docs/guide/exposingSwaggerOutput.adoc`):

```yaml
micronaut:
  router:
    static-resources:
      swagger:
        paths: classpath:META-INF/swagger
        mapping: /swagger/**
```

A similar mapping is used for `classpath:META-INF/swagger/views/swagger-ui`, and so on.

## Front-end assets

`openapi/build.gradle.kts` registers `download*` tasks of type `RemoteDownloadTask` (`buildSrc/src/main/kotlin/io/micronaut/build/internal/openapi/RemoteDownloadTask.kt`). At build time they fetch these files from `https://cdn.jsdelivr.net` and add them as main resources:

| Asset | Version key (`gradle/libs.versions.toml`) |
|---|---|
| `swagger-ui-bundle.js`, `swagger-ui-standalone-preset.js`, `swagger-ui.css` | `js-swagger-ui` |
| `openapi-explorer.min.js` | `js-openapi-explorer` |
| `redoc.standalone.js` | `js-redoc` |
| `rapidoc-min.js` | `js-rapidoc` |
| `rapipdf-min.js` | `js-rapipdf` |
| `@scalar/api-reference` `standalone.js` | `js-scalar` |

The guide says some resources (fonts and the like) are still loaded at view time from `cdn.jsdelivr.net` and `fonts.googleapis.com` (`src/main/docs/guide/openApiViews.adoc`).
