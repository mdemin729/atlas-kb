---
title: Interfaces
summary: Published Maven artifacts, public annotations/SPIs and configuration properties micronaut-test provides, and the libraries, properties and resources it consumes at run time.
order: 20
sources:
  - gradle.properties
  - settings.gradle
  - gradle/libs.versions.toml
  - test-core/build.gradle
  - test-junit5/build.gradle
  - test-spock/build.gradle
  - test-kotest5/build.gradle
  - test-rest-assured/build.gradle
  - test-netty-leak/build.gradle.kts
  - test-type-pollution/build.gradle.kts
  - test-bom/build.gradle
  - test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java
  - test-core/src/main/java/io/micronaut/test/support/server/TestEmbeddedServer.java
  - test-core/src/main/java/io/micronaut/test/support/server/TestExecutableEmbeddedServer.java
  - test-junit5/src/main/java/io/micronaut/test/extensions/junit5/MicronautTestResourceLocksProvider.java
provides:
  - kind: package
    name: "io.micronaut.test:micronaut-test-core"
    note: Framework-neutral core, annotations and SPI
  - kind: package
    name: "io.micronaut.test:micronaut-test-junit5"
    note: JUnit Jupiter extension and @MicronautTest
  - kind: package
    name: "io.micronaut.test:micronaut-test-spock"
    note: Spock extension and @MicronautTest
  - kind: package
    name: "io.micronaut.test:micronaut-test-kotest5"
    note: Kotest extension and @MicronautTest
  - kind: package
    name: "io.micronaut.test:micronaut-test-rest-assured"
    note: REST-assured RequestSpecification bean factory
  - kind: package
    name: "io.micronaut.test:micronaut-test-netty-leak"
    note: Netty LeakPresenceDetector extensions for JUnit and Spock
  - kind: package
    name: "io.micronaut.test:micronaut-test-type-pollution"
    note: ByteBuddy agent detecting JDK-8180450 type pollution
  - kind: package
    name: "io.micronaut.test:micronaut-test-bom"
    note: BOM aligning the modules above
consumes:
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-context"
  - kind: package
    name: "io.micronaut:micronaut-http-server"
    note: compileOnly in core, optional at run time (TestExecutableEmbeddedServer)
  - kind: package
    name: "io.micronaut.data:micronaut-data-connection-jdbc"
    note: compileOnly in core, optional (DelegatingDataSourceSqlHandler)
  - kind: package
    name: "io.r2dbc:r2dbc-spi"
    note: compileOnly in core, optional (ConnectionFactoryHandler)
  - kind: package
    name: "io.projectreactor:reactor-core"
    note: compileOnly in core, optional (ConnectionFactoryHandler)
  - kind: package
    name: "org.junit.jupiter:junit-jupiter-api"
  - kind: package
    name: "org.spockframework:spock-core"
  - kind: package
    name: "org.spockframework:spock-bom"
  - kind: package
    name: "io.kotest:kotest-runner-junit6-jvm"
  - kind: package
    name: "io.kotest:kotest-bom"
  - kind: package
    name: "org.jetbrains.kotlin:kotlin-stdlib-jdk8"
  - kind: package
    name: "org.jetbrains.kotlin:kotlin-reflect"
  - kind: package
    name: "io.rest-assured:rest-assured"
  - kind: package
    name: "io.rest-assured:rest-assured-bom"
  - kind: package
    name: "io.netty:netty-common"
  - kind: package
    name: "net.bytebuddy:byte-buddy"
---

# Interfaces

Micronaut Test exposes no network endpoints, topics or data stores of its own. What crosses its boundary is: Maven artifacts, Java/Kotlin APIs (annotations, SPIs, beans) used by test code and by other Micronaut modules, and configuration properties. Group `io.micronaut.test`, version `5.2.0` (`gradle.properties`). Artifact names follow `useStandardizedProjectNames = true` in `settings.gradle` (directory `test-x` → `micronaut-test-x`).

## Provides

### Published artifacts

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.test:micronaut-test-core` | Annotations, `AbstractMicronautExtension`, SPI, `@Sql`, external-server beans | `test-core/build.gradle` |
| package | `io.micronaut.test:micronaut-test-junit5` | JUnit Jupiter integration; also used for Python tests | `test-junit5/build.gradle` |
| package | `io.micronaut.test:micronaut-test-spock` | Spock integration | `test-spock/build.gradle` |
| package | `io.micronaut.test:micronaut-test-kotest5` | Kotest integration (built on Kotest 6.2.5) | `test-kotest5/build.gradle` |
| package | `io.micronaut.test:micronaut-test-rest-assured` | `RequestSpecification` factory | `test-rest-assured/build.gradle` |
| package | `io.micronaut.test:micronaut-test-netty-leak` | Netty leak presence extensions | `test-netty-leak/build.gradle.kts` |
| package | `io.micronaut.test:micronaut-test-type-pollution` | Type pollution agent | `test-type-pollution/build.gradle.kts` |
| package | `io.micronaut.test:micronaut-test-bom` | BOM | `test-bom/build.gradle` |

`test-suite-*` projects are not published (they apply no publishing module plugin).

### Public Java/Kotlin API

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other (annotation) | `io.micronaut.test.extensions.junit5.annotation.MicronautTest` | Marks a JUnit (or Python) test as a Micronaut test | `test-junit5/src/main/java/io/micronaut/test/extensions/junit5/annotation/MicronautTest.java` |
| other (annotation) | `io.micronaut.test.extensions.spock.annotation.MicronautTest` | Spock spec annotation | `test-spock/src/main/java/io/micronaut/test/extensions/spock/annotation/MicronautTest.java` |
| other (annotation) | `io.micronaut.test.extensions.kotest5.annotation.MicronautTest` | Kotest spec annotation | `test-kotest5/src/main/kotlin/io/micronaut/test/extensions/kotest5/annotation/MicronautTest.kt` |
| other (annotation) | `io.micronaut.test.annotation.MockBean` | Test-scoped replacing mock bean | `test-core/src/main/java/io/micronaut/test/annotation/MockBean.java` |
| other (annotation) | `io.micronaut.test.annotation.Sql` | Run SQL scripts in a test phase (experimental) | `test-core/src/main/java/io/micronaut/test/annotation/Sql.java` |
| other (enum) | `io.micronaut.test.annotation.TransactionMode` | `SEPARATE_TRANSACTIONS`, `SINGLE_TRANSACTION` | `test-core/src/main/java/io/micronaut/test/annotation/TransactionMode.java` |
| other (SPI bean) | `io.micronaut.test.context.TestExecutionListener` | Lifecycle callbacks for beans in the test context (implemented e.g. by Micronaut Data's transaction listener) | `test-core/src/main/java/io/micronaut/test/context/TestExecutionListener.java` |
| other (SPI bean) | `io.micronaut.test.context.TestMethodInterceptor` | Wraps setup/test/cleanup invocations | `test-core/src/main/java/io/micronaut/test/context/TestMethodInterceptor.java` |
| other (interface) | `io.micronaut.test.support.TestPropertyProvider` | Test class supplies dynamic properties | `test-core/src/main/java/io/micronaut/test/support/TestPropertyProvider.java` |
| other (ServiceLoader SPI) | `io.micronaut.test.support.TestPropertyProviderFactory` | Service-loaded property providers (hook for Micronaut Test Resources) | `test-core/src/main/java/io/micronaut/test/support/TestPropertyProviderFactory.java` |
| other (SPI bean) | `io.micronaut.test.support.sql.SqlHandler` | Executes `@Sql` scripts for a resource type | `test-core/src/main/java/io/micronaut/test/support/sql/SqlHandler.java` |
| other (base class) | `io.micronaut.test.extensions.AbstractMicronautExtension` | Base for framework adapters | `test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java` |
| other (Kotest extension) | `io.micronaut.test.extensions.kotest5.MicronautKotest5Extension` | Register in Kotest project config | `test-kotest5/src/main/kotlin/io/micronaut/test/extensions/kotest5/MicronautKotest5Extension.kt` |
| other (JUnit extension) | `io.micronaut.test.leak.JupiterLeakPresenceExtension` | Also registered via `META-INF/services/org.junit.jupiter.api.extension.Extension` | `test-netty-leak/src/main/resources/META-INF/services/org.junit.jupiter.api.extension.Extension` |
| other (Spock global extension) | `io.micronaut.test.leak.SpockLeakPresenceExtension` | Auto-registered via `META-INF/services/org.spockframework.runtime.extension.IGlobalExtension` | `test-netty-leak/src/main/resources/META-INF/services/org.spockframework.runtime.extension.IGlobalExtension` |
| other (API) | `io.micronaut.test.typepollution.TypePollutionTransformer`, `FocusListener`, `ThresholdFocusListener` | Agent install and focus-event checks | `test-type-pollution/src/main/java/io/micronaut/test/typepollution/` |

### Beans contributed to the test context

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other (bean) | `TestEmbeddedServer` | `@Primary EmbeddedServer` when `micronaut.test.server.url` is set | `test-core/src/main/java/io/micronaut/test/support/server/TestEmbeddedServer.java` |
| other (bean) | `TestExecutableEmbeddedServer` | `@Primary EmbeddedServer` launching `micronaut.test.server.executable` | `test-core/src/main/java/io/micronaut/test/support/server/TestExecutableEmbeddedServer.java` |
| other (bean) | `DataSourceSqlHandler`, `DelegatingDataSourceSqlHandler`, `ConnectionFactoryHandler` | `SqlHandler` implementations | `test-core/src/main/java/io/micronaut/test/support/sql/` |
| other (bean) | `RequestSpecification` (prototype) | From `RequestSpecificationFactory` | `test-rest-assured/src/main/java/io/micronaut/test/rest/assured/RequestSpecificationFactory.java` |

### Properties written into the test environment

These are set in the `test-properties` property source so that beans from other modules can read them.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other (property) | `micronaut.test.active.spec.clazz` | Active test class; drives `TestActiveCondition` | `test-core/src/main/java/io/micronaut/test/condition/TestActiveCondition.java` |
| other (property) | `micronaut.test.rollback` | From `@MicronautTest(rollback)` | `AbstractMicronautExtension.java:83` |
| other (property) | `micronaut.test.transactional` | From annotation / `transactional-default` rules | `AbstractMicronautExtension.java:84` |
| other (property) | `micronaut.test.transaction-mode` | From `@MicronautTest(transactionMode)` | `AbstractMicronautExtension.java:85` |
| other (refresh key) | `micronaut.test.spock.active.mocks` | Refresh key for `@MockBean` beans | `TestActiveCondition.java:37` |

## Consumes

### Runtime libraries

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-inject` | `api` of every framework module | `test-core/build.gradle` |
| package | `io.micronaut:micronaut-context` | `ApplicationContext`, `RefreshScope`, `EmbeddedApplication` | `test-core/build.gradle` |
| package | `io.micronaut:micronaut-http-server` | `compileOnly`; needed for `TestExecutableEmbeddedServer` | `test-core/build.gradle` |
| package | `io.micronaut.data:micronaut-data-connection-jdbc` | `compileOnly`; `DelegatingDataSource` unwrapping | `test-core/build.gradle` |
| package | `io.r2dbc:r2dbc-spi` | `compileOnly`; R2DBC `@Sql` | `test-core/build.gradle` |
| package | `io.projectreactor:reactor-core` | `compileOnly`; R2DBC `@Sql` | `test-core/build.gradle` |
| package | `org.junit.jupiter:junit-jupiter-api` | `api` of junit5 module (JUnit 6.1.3 managed); `compileOnly` in core and netty-leak | `test-junit5/build.gradle`, `gradle/libs.versions.toml` |
| package | `org.spockframework:spock-core`, `org.spockframework:spock-bom` | Spock `2.4-groovy-5.0` | `test-spock/build.gradle` |
| package | `io.kotest:kotest-runner-junit6-jvm`, `io.kotest:kotest-bom` | Kotest 6.2.5 | `test-kotest5/build.gradle` |
| package | `org.jetbrains.kotlin:kotlin-stdlib-jdk8`, `org.jetbrains.kotlin:kotlin-reflect` | Kotest module | `test-kotest5/build.gradle` |
| package | `io.rest-assured:rest-assured`, `io.rest-assured:rest-assured-bom` | REST-assured 6.0.1 | `test-rest-assured/build.gradle` |
| package | Groovy (`mn.groovy` catalog alias) | `implementation` of rest-assured module; exact coordinates come from the Micronaut catalog, not this repo | `test-rest-assured/build.gradle` |
| package | `io.netty:netty-common` | `LeakPresenceDetector` (Netty 4.2.7+) | `test-netty-leak/build.gradle.kts` |
| package | `net.bytebuddy:byte-buddy` | Bytecode instrumentation | `test-type-pollution/build.gradle.kts` |
| package | GraalVM native-image SDK (`mn.graalvm.nativeimage` alias) | `compileOnly` for `MicronautJUnit5Graal` substitution | `test-junit5/build.gradle` |

### Configuration read at run time

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other (property) | `micronaut.test.server.url` | Run against an existing server | `TestEmbeddedServer.java:46` |
| other (property) | `micronaut.test.server.executable` | Path to a JAR or native executable to launch | `TestExecutableEmbeddedServer.java:62` |
| other (property) | `micronaut.test.transactional-default` | `false` makes tests opt in to transactions | `AbstractMicronautExtension.java:86` |
| other (property) | `micronaut.server.port` | Port for the launched executable (`-1` = random) | `TestExecutableEmbeddedServer.java` |
| other (system property) | `micronaut.test.parallel.methods` | `true` disables the per-context JUnit lock | `MicronautTestResourceLocksProvider.java:56` |
| other (system property) | `junit.jupiter.extensions.autodetection.enabled` | Enables service-loaded `JupiterLeakPresenceExtension` | `src/main/docs/guide/nettyLeak.adoc` |
| other (system property, set) | `io.netty.customResourceLeakDetector` | Set by netty-leak to `WithTransferableScope` | `test-netty-leak/src/main/java/io/micronaut/test/leak/WithTransferableScope.java` |

### Resources used by `@Sql`

`@Sql` executes scripts against beans looked up by type (`javax.sql.DataSource` by default, or `io.r2dbc.spi.ConnectionFactory`) and name (`dataSourceName`, default `"default"`). The concrete databases are whatever the application under test configures; none is named by this library. The repository's own integration suites use H2, MySQL (Testcontainers + R2DBC) and PostgreSQL (Testcontainers + JPA) — see [Development](development.md).
