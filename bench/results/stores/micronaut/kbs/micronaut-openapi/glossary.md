---
title: Glossary
summary: Project-specific terms used in micronaut-openapi such as TypeElementVisitor, group, view, extra schema, retention transformer and codegen.
order: 70
sources:
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiApplicationVisitor.java
  - openapi-annotations/src/main/java/io/micronaut/openapi/annotation/OpenAPIGroup.java
---

# Glossary

| Term | Meaning |
|---|---|
| TypeElementVisitor | Micronaut compile-time hook (`io.micronaut.inject.visitor`) invoked per class/method by the compiler; all spec building is done in these. |
| VisitorContext | Per-compilation state holder, used to pass the `OpenAPI` model and endpoint infos between visitors. |
| Group | Named subset of endpoints (`@OpenAPIGroup`, `micronaut.openapi.groups.*`) producing its own spec file. |
| Version | Micronaut router API version; combined with group as the key `(group, version)` for each generated spec. |
| View | Generated static HTML UI (Swagger UI, ReDoc, RapiDoc, OpenAPI Explorer, Scalar, RapiPDF) for a spec. |
| Include / Exclude | `@OpenAPIInclude` pulls controllers from other classes/libraries into the spec; `@OpenAPIExclude` removes them. |
| Extra schema | Schema added to the spec although unreferenced (`@OpenAPIExtraSchema`). |
| Decorator | Schema name prefix/postfix by package (`micronaut.openapi.schema.decorator.*`). |
| Dynamic refs | OpenAPI 3.1 `$dynamicRef`/`$dynamicAnchor` output for recursive/generic schemas. |
| Retention-policy transformer | `AnnotationTransformer` making Swagger annotations visible to Micronaut metadata. |
| Codegen | OpenAPI Generator `DefaultCodegen` subclass, e.g. `java-micronaut-client`. |
| Management / endpoints | Micronaut management or Spring actuator endpoints documented with `endpoints.*` options. |
