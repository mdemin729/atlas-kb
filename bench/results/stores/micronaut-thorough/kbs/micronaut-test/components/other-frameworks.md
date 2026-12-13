---
title: Spock, Kotest 5 and REST Assured modules
summary: The remaining adapters on top of test-core: test-spock, test-kotest5 (reuses junit5) and test-rest-assured (RequestSpecification factory), plus the Python test suite.
order: 40
sources:
  - test-spock/build.gradle
  - test-kotest5/build.gradle
  - test-rest-assured/build.gradle
  - test-rest-assured/src/main/java/io/micronaut/test/rest/assured/RequestSpecificationFactory.java
  - test-suite-python/build.gradle
---

# Spock, Kotest 5 and REST Assured modules

## test-spock

`io.micronaut.test:micronaut-test-spock`. Sources: `test-spock/src/main/java/io/micronaut/test/extensions/spock/MicronautSpockExtension.java` and `.../annotation/MicronautTest.java`. It is the Spock counterpart of [test-junit5](junit5.md), built on `AbstractMicronautExtension` from [test-core](test-core.md). It exposes `spock-core` (and the Spock BOM platform) as `api`, excluding `groovy-all`. Tests use Groovy with `micronaut-inject-groovy`. The `@MockBean` doc in core refers to Spock's mocking API, and the `TestActiveCondition.ACTIVE_MOCKS` key is named `micronaut.test.spock.active.mocks`.

## test-kotest5

`io.micronaut.test:micronaut-test-kotest5`. Sources: `MicronautKotest5Extension.kt`, `MicronautKotest5Context.kt`, `annotation/MicronautTest.kt` under `test-kotest5/src/main/kotlin/io/micronaut/test/extensions/kotest5/`. `api` dependencies: test-core, `micronaut-context`, Kotest BOM and `kotest-runner-junit5-jvm`; `implementation` on `projects.micronautTestJunit5` (so it reuses JUnit 5 pieces) plus Kotlin stdlib/reflect. Tests run with `includeEngines("kotest")` and use `kaptTest` for `micronaut-inject-java`. Development of a separate older `test-kotest` module is referenced in `gradle.properties` (`kotesttests=test-kotest/...`), but that module is not in `settings.gradle`; the BOM suppresses regressions for `micronaut-test-kotest`.

## test-rest-assured

`io.micronaut.test:micronaut-test-rest-assured`. Single class `RequestSpecificationFactory` (`@Factory`, `@Requires(beans = EmbeddedServer.class)`), producing `@Prototype` `io.restassured.specification.RequestSpecification` beans:

- Default: `RestAssured.given().port(embeddedServer.getPort())`.
- When property `micronaut.test.server.url` (`TestEmbeddedServer.PROPERTY`) is set: `RestAssured.given().baseUri(url)`.

`api` dependencies: test-core, REST Assured (via its BOM, excluding `groovy`), `micronaut-inject`.

## test-suite-* projects

`test-suite-sql-r2dbc`, `test-suite-at-sql-jpa` and `test-suite-python` are integration-test projects using the `io.micronaut.build.internal.micronaut-test-suite` convention (see `buildSrc/`), not published libraries. `test-suite-python` exercises `micronaut-test-junit5` with Micronaut's Python support (`micronaut-inject-python-test`, `micronaut-context-python`), with `micronaut.python.pool.enabled=false`; its Gradle plugin is `io.micronaut.build.internal.python` and CI runs it in `.github/workflows/python.yml`. `test-suite-micronaut-data-jdbc` exists on disk but is not included in `settings.gradle`.
