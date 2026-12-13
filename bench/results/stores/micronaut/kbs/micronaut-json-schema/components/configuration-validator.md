---
title: Configuration validator
summary: Validates Micronaut Environment properties and DI wiring against classpath JSON Schemas, with CLI, report formats, management endpoints, health indicators and a custom-rule SPI.
order: 50
sources:
  - json-schema-configuration-validator/build.gradle.kts
  - json-schema-configuration-validator/src/main/java/io/micronaut/jsonschema/configuration/validator/ConfigurationJsonSchemaValidator.java
  - json-schema-configuration-validator/src/main/java/io/micronaut/jsonschema/configuration/validator/ConfigurationValidatorConfiguration.java
  - json-schema-configuration-validator/src/main/java/io/micronaut/jsonschema/configuration/validator/management/ConfigurationEndpoint.java
  - src/main/docs/guide/configurationValidator.adoc
---

# Configuration validator

Module `json-schema-configuration-validator`, package `io.micronaut.jsonschema.configuration.validator`. Depends (api) on `json-schema-utils`, `micronaut-inject`, `micronaut-json-core`; `micronaut-management` is `compileOnly` and optional.

## Structure

| Area | Classes |
|---|---|
| Core validation | `ConfigurationJsonSchemaValidator` (implements `ConfigurationValidator`), `SchemaValidator`, `ValueCoercer`, `NestedPropertyMapBuilder`, `JsonPointer` |
| Models | `model.ConfigurationSchema`, `ConfigurationSchemaProperty`, `MicronautMetadata` (`x-micronaut.prefix`) |
| Results | `ConfigurationError`, `ConfigurationErrors` (bean with `getCurrentErrors()`) |
| Rule SPI | `ConfigurationRule`, `ConfigurationValidationContext`; loaded by `ConfigurationRules.load` via `ServiceLoader` from `META-INF/services/io.micronaut.jsonschema.configuration.validator.ConfigurationRule` (the module ships `LoadBalancerStrategyConfigurationRule`) |
| DI validation | `DefaultDependencyInjectionValidator`, `DependencyInjectionErrors`, `DependencyInjectionValidationStrategy` (`reachable`, `application-beans`, `all-beans`) |
| Reporting | `report.JsonConfigurationErrorReporter`, `HtmlConfigurationErrorReporter`, `SystemErrConfigurationErrorReporter` |
| CLI | `cli.ConfigurationJsonSchemaValidatorCli`, `ConfigurationJsonSchemaValidatorCliBootstrap` |
| Runtime | `management.ConfigurationEndpoint`, `ConfigurationHealthIndicator`, `InjectErrorsEndpoint`, `InjectErrorsHealthIndicator` |
| Test resources | `AutoTestResourcesPropertyExpressionResolver`, registered under `META-INF/micronaut/io.micronaut.context.env.PropertyExpressionResolver` |

## Behaviour

- `validate(ClassLoader, Environment)` loads schemas through `JsonSchemaClassPathResourceLoader.createDefault`, groups them by `x-micronaut.prefix`, runs schema validation plus rules, and returns a set of `ConfigurationError`.
- Placeholders are validated after Micronaut resolves them. `readable-bytes` format accepts whole bytes or `KB`/`MB`/`GB` suffixes.
- Unknown keys are errors (`fail-on-not-present`, default true). Built-in suppressions: `micronaut.classloader`, `micronaut.home`, `micronaut.log.level.*`, `micronaut.processing`, `micronaut.test`, `micronaut.test-resources*`, `datasources.*.db-type`, `datasources.*.x-protocol-url` (`ConfigurationValidatorConfiguration.java:55`). User suppressions downgrade matches to warnings. Deprecated properties give warnings.
- The first result is cached for the context lifetime (`cache`, default true).

## CLI

Two entry points: `ConfigurationJsonSchemaValidatorCli` (needs the full classpath) and `ConfigurationJsonSchemaValidatorCliBootstrap` (minimal classpath; only parses `--classpath` and forwards the rest). Options seen in the guide: `--classpath`, `--environments`, `--out`, `--format`, `--suppress-inject-errors`, `--validate-dependency-injection`, `--dependency-injection-validation-strategy`. Writes `configuration-errors.json` and `configuration-errors.html` to `--out`.

## Management integration

| Id | Class | Switch |
|---|---|---|
| endpoint `configurationerrors` | `ConfigurationEndpoint` (`GET`, body `{ "errors": [...] }`) | `endpoints.configurationerrors.enabled` and `micronaut.jsonschema.configuration.validator.endpoint.enabled` |
| endpoint `injecterrors` | `InjectErrorsEndpoint` | `micronaut.jsonschema.configuration.validator.injecterrors.endpoint.enabled` |
| health `configurationerrors` | `ConfigurationHealthIndicator` (DOWN on errors) | `endpoints.health.configurationerrors.enabled` |
| health `injecterrors` | `InjectErrorsHealthIndicator` | `endpoints.health.injecterrors.enabled` |

Both are `@Requires(classes = Endpoint.class)`, so they exist only with `micronaut-management` on the classpath. Invalid configuration can stop startup before these beans exist.
