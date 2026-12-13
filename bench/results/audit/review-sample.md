# Audit verdicts to check by hand

36 statements taken from wiki pages, with what two verifiers found in the code. For each, open the file named as evidence in the clone and mark whether the first verifier's verdict is right.

## Wikis of sonnet-overview

Clones: `bench\data\gen\micronaut\repos`

### Contradicted by both verifiers

1. **micronaut-gradle-plugin/components/codegen-and-utility-plugins.md**: All plugins except the catalog plugin apply MicronautBasePlugin and attach an extension under micronaut { }.
    - Opus: contradicted, `graalvm-plugin/src/main/java/io/micronaut/gradle/graalvm/MicronautGraalPlugin.java:56`. MicronautGraalPlugin.apply applies NativeImagePlugin, not MicronautBasePlugin, and only reacts when the minimal library/application or component plugins are applied, so not every non-catalog plugin applies the base plugin.
    - Sonnet: contradicted, `graalvm-plugin/src/main/java/io/micronaut/gradle/graalvm/MicronautGraalPlugin.java:56`. MicronautGraalPlugin applies NativeImagePlugin, not MicronautBasePlugin, so "all plugins except catalog" is false. Other plugins (docker, aot, openapi, jsonschema) do apply the base plugin.
    - [ ] the Opus verdict is right   [ ] it is wrong

2. **micronaut-validation/components/validation-runtime.md**: ReactiveValidator adds validatePublisher and validateCompletionStage on top of ExecutableMethodValidator.
    - Opus: contradicted, `validation/src/main/java/io/micronaut/validation/validator/ReactiveValidator.java:31`. ReactiveValidator is a standalone interface that extends nothing; it only declares validatePublisher and validateCompletionStage.
    - Sonnet: contradicted, `validation/src/main/java/io/micronaut/validation/validator/ReactiveValidator.java:31`. ReactiveValidator is declared as `public interface ReactiveValidator` with no extends clause. It declares validatePublisher and validateCompletionStage itself and does not build on ExecutableMethodValidator.
    - [ ] the Opus verdict is right   [ ] it is wrong

3. **micronaut-gradle-plugin/components/codegen-and-utility-plugins.md**: MicronautCatalogSettingsPlugin is a settings plugin that creates a version catalog named mn from io.micronaut.platform:micronaut-platform:<version>, where the version comes from the Gradle property micronautVersion, and it parses the platform TOML itself using LenientVersionCatalogParser and RichVersionParser with org.tomlj:tomlj.
    - Opus: contradicted, `platform-catalog-plugin/src/main/java/io/micronaut/gradle/catalog/MicronautCatalogSettingsPlugin.java:63`. The mn catalog is created with Gradle's catalog.from("io.micronaut.platform:micronaut-platform:"+version), so Gradle loads the platform catalog; LenientVersionCatalogParser only parses optional override.versions.toml files (lines 65-71), and the version can also come from libs.versions.toml (line 120).
    - Sonnet: contradicted, `platform-catalog-plugin/src/main/java/io/micronaut/gradle/catalog/MicronautCatalogSettingsPlugin.java:63-67`. The mn catalog is created with catalog.from("io.micronaut.platform:micronaut-platform:"+version), so Gradle loads the platform TOML itself. LenientVersionCatalogParser only parses the local override TOML file. The version does come from the micronautVersion Gradle property, and tomlj is used, but only to read the micronaut version from gradle/libs.versions.toml.
    - [ ] the Opus verdict is right   [ ] it is wrong

4. **micronaut-sourcegen/interfaces.md**: `io.micronaut:micronaut-core-processor` is an `api` dependency in sourcegen-generator and `compileOnly` in the other modules, supplying `ClassElement`, `VisitorContext` and `SoftServiceLoader`.
    - Opus: contradicted, `sourcegen-bytecode-writer-tck/build.gradle.kts:17`. core-processor is api in sourcegen-generator, but sourcegen-bytecode-writer-tck also declares it as api, so it is not compileOnly in all the other modules.
    - Sonnet: contradicted, `sourcegen-bytecode-writer-tck/build.gradle.kts:17`. sourcegen-generator declares it as api (build.gradle.kts:7), and sourcegen-model, sourcegen-bytecode-writer and sourcegen-bytecode-writer-core use compileOnly. But sourcegen-bytecode-writer-tck also declares it as api, so 'compileOnly in the other modules' is wrong.
    - [ ] the Opus verdict is right   [ ] it is wrong

5. **micronaut-platform/interfaces.md**: The `boms-*` entries (about 70) are listed in `gradle/libs.versions.toml` lines 114-185, and each `boms-micronaut-X` maps to `io.micronaut.<group>:micronaut-X-bom`.
    - Opus: contradicted, `gradle/libs.versions.toml:173`. Lines 114-185 hold 72 boms-micronaut entries, but not all follow io.micronaut.<group>:micronaut-X-bom: serialization maps to micronaut-serde-bom, discovery to micronaut-discovery-client-bom (line 125), and core to io.micronaut:micronaut-core-bom (line 121).
    - Sonnet: contradicted, `gradle/libs.versions.toml:125`. The boms-* entries span 114-185, but not every one maps to micronaut-X-bom: discovery maps to micronaut-discovery-client-bom (line 125) and serialization to micronaut-serde-bom (line 173).
    - [ ] the Opus verdict is right   [ ] it is wrong

6. **micronaut-security/architecture.md**: The SecurityFilter constructors are annotated @Deprecated(forRemoval = true).
    - Opus: contradicted, `security/src/main/java/io/micronaut/security/filters/SecurityFilter.java:142`. Only the two older constructors (lines 102, 124) are @Deprecated(forRemoval = true); the six-argument @Inject constructor is not deprecated.
    - Sonnet: contradicted, `security/src/main/java/io/micronaut/security/filters/SecurityFilter.java:142`. Only the first two constructors (lines 102 and 124) carry @Deprecated(forRemoval = true). The third, @Inject constructor at line 143 is not deprecated.
    - [ ] the Opus verdict is right   [ ] it is wrong

### Contradicted by one verifier only

7. **micronaut-validation/components/validation-processor.md**: ValidationVisitor annotates fields, constructors, methods and their owning class with RequiresValidation when constraints, @Valid or @ValidatedElement are involved.
    - Opus: contradicted, `validation-processor/src/main/java/io/micronaut/validation/visitor/ValidationVisitor.java:160`. Only Constraint and Valid stereotypes trigger RequiresValidation; @ValidatedElement (ANN_CASCADE) is never checked but is added by the visitor as an output marker (line 165).
    - Sonnet: supported, `validation-processor/src/main/java/io/micronaut/validation/visitor/ValidationVisitor.java:94-95`. visitConstructor, visitMethod (lines 121-122) and visitField (136-137) annotate the element and the owning class with RequiresValidation. This happens when parameters or return types have constraints, @Valid or @ValidatedElement.
    - [ ] the Opus verdict is right   [ ] it is wrong

8. **micronaut-cache/interfaces.md**: `micronaut-aop`, `micronaut-inject` and `micronaut-http` are declared as `api` dependencies of cache-core.
    - Opus: contradicted, `cache-core/build.gradle:6`. Weak call based only on order: all three are api dependencies, but the file lists them as aop, http, inject (lines 6-8), not aop, inject, http.
    - Sonnet: supported, `cache-core/build.gradle:6`. api(mn.micronaut.aop), api(mn.micronaut.http) and api(mn.micronaut.inject) are declared.
    - [ ] the Opus verdict is right   [ ] it is wrong

9. **micronaut-mcp/interfaces.md**: The POST /mcp endpoint is active when `transport=HTTP`, which is the default, and it validates the Origin and `MCP-Protocol-Version` headers.
    - Opus: contradicted, `micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/package-info.java:21`. The stateless package requires micronaut.mcp.server.transport=HTTP with no defaultValue, so the endpoint is not active unless the property is set (docs serverType.adoc:1 say you must define it); the Origin/MCP-Protocol-Version checks are in McpTransportSecurityFilter.
    - Sonnet: supported, `micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/package-info.java:21`. The stateless package requires transport=HTTP, and `McpServerConfiguration.java:37` sets HTTP as the default. `McpTransportSecurityFilter` validates Origin and MCP-Protocol-Version. One caveat: the package requirement has no `defaultValue`, so the property may need to be set explicitly.
    - [ ] the Opus verdict is right   [ ] it is wrong

10. **micronaut-core/architecture.md**: In http-server-netty, the optional dependencies Jackson, WebSocket and HTTP/3 are declared compileOnly and enabled at runtime via @Requires conditions.
    - Opus: contradicted, `http-server-netty/src/main/java/io/micronaut/http/server/netty/websocket/WebSocketUpgradeHandlerFactory.java:34`. All three are compileOnly (build.gradle.kts:32,33,37), but only WebSocket has a @Requires(classes=...) condition; no @Requires in the module's main sources covers Jackson or HTTP/3.
    - Sonnet: supported, `http-server-netty/build.gradle.kts:32-37`. micronautJacksonDatabind, micronautWebsocket and micronautHttpNettyHttp3 are compileOnly. @Requires is used in the module, for example websocket/WebSocketUpgradeHandlerFactory.java. I did not check that each of the three optional features has its own @Requires.
    - [ ] the Opus verdict is right   [ ] it is wrong

11. **micronaut-tracing/interfaces.md**: The OTel annotations @WithSpan and @SpanAttribute are mapped to the Micronaut tracing annotations (@NewSpan, @ContinueSpan, @SpanTag) at compile time by WithSpanAnnotationTransformer.
    - Opus: contradicted, `tracing-opentelemetry-annotation/src/main/java/io/micronaut/tracing/opentelemetry/processing/WithSpanAnnotationTransformer.java:46`. WithSpanAnnotationTransformer maps only @WithSpan, and only to @NewSpan; @SpanAttribute is mapped to @SpanTag by a separate SpanAttributeAnnotationMapper.
    - Sonnet: supported, `tracing-opentelemetry-annotation/src/main/java/io/micronaut/tracing/opentelemetry/processing/WithSpanAnnotationTransformer.java:42-51`. The transformer maps @WithSpan to @NewSpan with an interceptor binding. SpanAttributeAnnotationMapper.java:41-42 maps @SpanAttribute to @SpanTag. Both run in the annotation processing step, i.e. at compile time. @ContinueSpan is not part of either mapping.
    - [ ] the Opus verdict is right   [ ] it is wrong

12. **micronaut-sql/interfaces.md**: `BasicJdbcConfiguration` is defined in the micronaut-jdbc module and backs the `datasources.<name>.*` configuration (url, username, password, driver-class-name, dialect, pool-specific props), where the name `default` is primary.
    - Opus: supported, `jdbc/src/main/java/io/micronaut/jdbc/BasicJdbcConfiguration.java:35`. The interface in the jdbc module defines PREFIX = "datasources" with url/driver/username/password accessors; the pool modules' DatasourceConfiguration classes use @EachProperty(value = BasicJdbcConfiguration.PREFIX, primary = "default") (e.g. jdbc-hikari/.../DatasourceConfiguration.java:42) and carry dialect and pool-specific properties.
    - Sonnet: contradicted, `jdbc/src/main/java/io/micronaut/jdbc/BasicJdbcConfiguration.java:30`. It is an interface that sets PREFIX = "datasources". It has no dialect or pool-specific properties and no `default` primary handling. The interface only defines getters and setters for name, url, driver class name, username, password and validation query. The binding to `datasources.<name>` would be in implementing classes, which I did not find in the jdbc module.
    - [ ] the Opus verdict is right   [ ] it is wrong

### Supported by both verifiers

13. **micronaut-data/interfaces.md**: The `io.micronaut.data:micronaut-data-runtime` package contains `DataIntroductionAdvice`, interceptors and `DataConfiguration`.
    - Opus: supported, `data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java:50`. DataIntroductionAdvice is in data-runtime's intercept package, and DataConfiguration is in data-runtime/.../runtime/config/DataConfiguration.java:31.
    - Sonnet: supported, `data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java`. DataIntroductionAdvice and DataConfiguration (runtime/config) exist in data-runtime.
    - [ ] the Opus verdict is right   [ ] it is wrong

14. **micronaut-build/interfaces.md**: The package `io.micronaut.build.internal:micronaut-kotlin-build-plugins` depends on the main micronaut-gradle-plugins suite.
    - Opus: supported, `micronaut-kotlin-build-plugins/build.gradle.kts:14`. implementation(projects.micronautGradlePlugins) declares the dependency on the main plugins project.
    - Sonnet: supported, `micronaut-kotlin-build-plugins/build.gradle.kts:14`. implementation(projects.micronautGradlePlugins).
    - [ ] the Opus verdict is right   [ ] it is wrong

15. **micronaut-validation/components/validation-processor.md**: ValidationAnnotationRemapper is an AnnotationRemapper for all packages that adds the @Inherited stereotype to @Valid and to any annotation meta-annotated with @Constraint, and copies Constraint.validatedBy into the member ValidationAnnotationUtil.CONSTRAINT_VALIDATED_BY.
    - Opus: supported, `validation-processor/src/main/java/io/micronaut/validation/transformer/ValidationAnnotationRemapper.java:40`. getPackageName returns ALL_PACKAGES; Valid and Constraint-stereotyped annotations get the Inherited stereotype, and validatedBy is copied into ValidationAnnotationUtil.CONSTRAINT_VALIDATED_BY (lines 45-64).
    - Sonnet: supported, `validation-processor/src/main/java/io/micronaut/validation/transformer/ValidationAnnotationRemapper.java:39-65`. It returns ALL_PACKAGES and adds the Inherited stereotype to Valid and to annotations meta-annotated with Constraint. For the latter it also copies validatedBy into ValidationAnnotationUtil.CONSTRAINT_VALIDATED_BY, but only when validatedBy is non-empty.
    - [ ] the Opus verdict is right   [ ] it is wrong

16. **micronaut-mcp/components/clients.md**: In micronaut-mcp-client-java-sdk, McpClientFactory creates, per connection, either a sync (McpSyncClient) or an async (McpAsyncClient) SDK client, not both. Clients are initialized on creation and closed on failure.
    - Opus: supported, `micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk/McpClientFactory.java:61`. The Javadoc says a connection has either a sync or an async client, not both, initialized on creation and closed on failure, and mcpSyncClient/mcpAsyncClient call initialize() and close the client in their catch blocks.
    - Sonnet: supported, `micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk/McpClientFactory.java:60`. Javadoc and the separate sync and async factory methods show one kind of client per connection, initialised on creation and closed on failure.
    - [ ] the Opus verdict is right   [ ] it is wrong

17. **micronaut-sql/architecture.md**: jOOQ and JDBI ship both Micronaut Data and Spring transaction adapters, located in jooq/.../spring/ and jdbi/.../transaction/spring/.
    - Opus: supported, `jdbi/src/main/java/io/micronaut/configuration/jdbi/transaction/spring/SpringTransactionHandler.java:40`. JDBI has transaction/spring/SpringTransactionHandler and transaction/micronaut/MicronautDataTransactionHandler; jOOQ has spring/SpringTransactionProvider and MicronautTransactionProvider.
    - Sonnet: supported, `jdbi/src/main/java/io/micronaut/configuration/jdbi/transaction/spring/SpringTransactionHandler.java`. jdbi has transaction/micronaut/MicronautDataTransactionHandler and transaction/spring/SpringTransactionHandler. jooq has MicronautTransaction and MicronautTransactionProvider, plus SpringTransaction and SpringTransactionProvider in jooq/spring/.
    - [ ] the Opus verdict is right   [ ] it is wrong

18. **micronaut-redis/architecture.md**: DefaultRedisClusterClientFactory takes over when `redis.uris` is set, and NamedRedisClientFactory creates one set of beans per `redis.servers.<name>` entry using `@EachBean`, each qualified by name.
    - Opus: supported, `redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/DefaultRedisClusterClientFactory.java:45`. The cluster factory requires `redis.uris`; NamedRedisClientFactory uses @EachBean(NamedRedisServersConfiguration.class) (backed by @EachProperty on redis.servers) and looks beans up with Qualifiers.byName.
    - Sonnet: supported, `redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/NamedRedisClientFactory.java:72`. Cluster factory requires redis.uris (line 45); the named factory uses @EachBean over an @EachProperty config for redis.servers, looked up by name qualifier.
    - [ ] the Opus verdict is right   [ ] it is wrong

## Wikis of opus-overview

Clones: `bench\data\gen\micronaut-opus\repos`

### Contradicted by both verifiers

19. **micronaut-sql/architecture.md**: Each JDBC pool module (`jdbc-hikari`, `jdbc-tomcat`, `jdbc-dbcp`, `jdbc-ucp`, `jdbc-unpooled`) declares its own `@EachProperty("datasources")` configuration class and a factory that produces a `DataSource` per entry.
    - Opus: contradicted, `jdbc-dbcp/src/main/java/io/micronaut/configuration/jdbc/dbcp/DatasourceFactory.java:65`. The DBCP factory has only an @EachBean(DataSource.class) metadata method and creates no DataSource per entry; the DBCP DatasourceConfiguration itself extends BasicDataSource (DatasourceConfiguration.java:53).
    - Sonnet: contradicted, `jdbc-dbcp/src/main/java/io/micronaut/configuration/jdbc/dbcp/DatasourceFactory.java:42`. The dbcp DatasourceFactory only produces DataSourcePoolMetadata. The DatasourceConfiguration extends BasicDataSource and is itself the DataSource, so no factory produces a DataSource there.
    - [ ] the Opus verdict is right   [ ] it is wrong

20. **micronaut-test/interfaces.md**: AbstractMicronautExtension writes the properties `micronaut.test.rollback`, `micronaut.test.transactional` and `micronaut.test.transaction-mode` into the `test-properties` property source, at lines 83, 84 and 85.
    - Opus: contradicted, `test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java:83-85`. Lines 83-85 only declare the constants TEST_ROLLBACK, TEST_TRANSACTIONAL and TEST_TRANSACTION_MODE; the testProperties.put calls are at lines 328, 329 and 402/404/407.
    - Sonnet: contradicted, `test-core/src/main/java/io/micronaut/test/extensions/AbstractMicronautExtension.java:83-85`. Lines 83-85 only declare the three property-name constants. The values are written into `testProperties` at lines 328-329 (rollback and transaction-mode) and 402-407 (transactional).
    - [ ] the Opus verdict is right   [ ] it is wrong

21. **micronaut-sql/interfaces.md**: `org.hibernate.SessionFactory` and `TransactionalSession` beans are produced per data source / `jpa.<name>` by `SessionFactoryPerDataSourceFactory`.
    - Opus: contradicted, `hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/TransactionalSession.java:29`. SessionFactoryPerDataSourceFactory only builds SessionFactory (line 130); TransactionalSession is its own @EachBean(SessionFactory.class) introduction-advice interface, not produced by that factory.
    - Sonnet: contradicted, `hibernate-jpa/src/main/java/io/micronaut/configuration/hibernate/jpa/TransactionalSession.java:29`. SessionFactoryPerDataSourceFactory produces the SessionFactory per DataSource (line 127-130). TransactionalSession is not produced there. It is an interface annotated @EachBean(SessionFactory.class), and the factory file doesn't mention it.
    - [ ] the Opus verdict is right   [ ] it is wrong

22. **micronaut-data/components/transactions-and-connections.md**: `data-tx` has an `api` dependency on `data-connection`, and `data-connection` depends only on Micronaut AOP, context propagation and Reactor.
    - Opus: contradicted, `data-connection/build.gradle:13-16`. data-tx has `api projects.micronautDataConnection` (data-tx/build.gradle:12), but data-connection's implementation dependencies are reactor, micronaut-aop, context-propagation and also micronaut-core-reactive, so it does not depend only on AOP, context propagation and Reactor.
    - Sonnet: contradicted, `data-connection/build.gradle:13-16`. data-tx has `api projects.micronautDataConnection` (data-tx/build.gradle:12). But data-connection also depends on `mn.micronaut.core.reactive`, so it does not depend only on AOP, context propagation and Reactor.
    - [ ] the Opus verdict is right   [ ] it is wrong

23. **micronaut-cache/components/management-and-noop.md**: All CachesEndpoint operations go through the injected CacheManager<Object> and the cache's async() view.
    - Opus: contradicted, `cache-management/src/main/java/io/micronaut/cache/management/CachesEndpoint.java:69`. getCaches and getCache use SyncCache::getCacheInfo rather than the async() view; only the entry lookup and invalidate operations call async().
    - Sonnet: contradicted, `cache-management/src/main/java/io/micronaut/cache/management/CachesEndpoint.java:69`. getCaches() calls SyncCache::getCacheInfo and getCache() calls Cache::getCacheInfo, so neither uses async(). The other operations do use async().
    - [ ] the Opus verdict is right   [ ] it is wrong

24. **micronaut-sql/interfaces.md**: `org.jooq.Configuration` and `org.jooq.DSLContext` beans are created per `DataSource` / R2DBC `ConnectionFactory` by `DSLContextFactory`.
    - Opus: contradicted, `jooq/src/main/java/io/micronaut/configuration/jooq/DSLContextFactory.java:46`. DSLContextFactory only creates DSLContext per jOOQ Configuration; Configuration beans per DataSource/ConnectionFactory come from JooqConfigurationFactory and R2dbcJooqConfigurationFactory.
    - Sonnet: contradicted, `jooq/src/main/java/io/micronaut/configuration/jooq/DSLContextFactory.java:46`. DSLContextFactory only creates DSLContext, with @EachBean(Configuration.class). The Configuration beans come from JooqConfigurationFactory (@EachBean(DataSource.class), line 68) and R2dbcJooqConfigurationFactory (@EachBean(ConnectionFactory.class), line 66).
    - [ ] the Opus verdict is right   [ ] it is wrong

### Contradicted by one verifier only

25. **micronaut-serialization/components/serde-processor.md**: SerdeSourceGenVisitor.getOrder() returns IntrospectedTypeElementVisitor.POSITION + 50, so it runs after SerdeAnnotationVisitor and before the bean introspection is written, and it is an ISOLATING visitor.
    - Opus: supported, `serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SerdeSourceGenVisitor.java:216-230`. getOrder returns POSITION + 50 and getVisitorKind returns ISOLATING; the Javadoc says visitors run from highest to lowest order, and SerdeAnnotationVisitor uses POSITION + 100, so this visitor runs after it and before the introspection.
    - Sonnet: contradicted, `serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SerdeSourceGenVisitor.java:224`. getOrder is POSITION+50 and the visitor is ISOLATING (line 229). SerdeAnnotationVisitor uses POSITION+100 (line 1934). Lower order runs first, so SerdeSourceGenVisitor runs before SerdeAnnotationVisitor, not after it.
    - [ ] the Opus verdict is right   [ ] it is wrong

26. **micronaut-micrometer/architecture.md**: WebMetricsServerCondition disables the core server filter when ObservationServerFilter is on the classpath, unless micrometer.observation.http.server.enabled is explicitly set to false.
    - Opus: supported, `micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/WebMetricsServerCondition.java:30-34`. If ObservationServerFilter is present, the condition returns false unless the property is set to false; an explicit false makes it return true.
    - Sonnet: contradicted, `micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/WebMetricsServerCondition.java:30`. With the class present and the property unset, the condition returns false. With the property set, line 34 returns true only if it is false. So set-to-true also disables the core filter, which the statement's 'unless explicitly set to false' glosses over.
    - [ ] the Opus verdict is right   [ ] it is wrong

27. **micronaut-security/architecture.md**: When no security rule decides, SecurityFilter rejects requests with 401 for anonymous users or 403 for authenticated users, unless the route is unknown and cannot be a static resource.
    - Opus: contradicted, `security/src/main/java/io/micronaut/security/filters/SecurityFilter.java:244`. A request with no route passes only when routeMatch == null AND !isRejectNotFound() AND !mayBeStaticResource; reject-not-found defaults to true, so being unknown and non-static is not enough on its own.
    - Sonnet: supported, `security/src/main/java/io/micronaut/security/filters/SecurityFilter.java:242-249`. When no rule decides, the request proceeds only if there is no route match, reject-not-found is false and the path may not be a static resource. Otherwise the filter rejects with 403 if authenticated and 401 if not.
    - [ ] the Opus verdict is right   [ ] it is wrong

28. **micronaut-micrometer/architecture.md**: Registry modules are gated by a package-level @Requires(property = "micronaut.metrics.export.<backend>.enabled", notEquals = "false") in their package-info.java.
    - Opus: supported, `micrometer-registry-atlas/src/main/java/io/micronaut/configuration/metrics/micrometer/atlas/package-info.java:20`. Every micrometer-registry-* package-info.java has @Requires(property = <X>_ENABLED, notEquals = StringUtils.FALSE), where each <X>_ENABLED is its <X>_CONFIG constant plus ".enabled".
    - Sonnet: contradicted, `micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/logging/package-info.java:20`. Most registry modules use property notEquals false in package-info. The core logging registry instead uses value=true with defaultValue=false.
    - [ ] the Opus verdict is right   [ ] it is wrong

29. **micronaut-redis/architecture.md**: The choice between standalone, master/replica and cluster is made by mutually exclusive @Requires conditions on factories (redis.uris present vs missing, redis.pool.enabled, redis.enabled).
    - Opus: contradicted, `redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/DefaultRedisClientFactory.java:74-91`. Master/replica is not picked by a @Requires condition; redisConnection checks at runtime whether a URI and replica URIs are configured and then calls MasterReplica.connect.
    - Sonnet: supported, `redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/DefaultRedisClusterClientFactory.java:45`. The cluster factory requires the uris property and the standalone factory requires it missing. The pool factory and configuration classes add conditions on redis.pool.enabled and redis.enabled.
    - [ ] the Opus verdict is right   [ ] it is wrong

30. **micronaut-test/architecture.md**: The core looks up $<TestClass>$Definition / $<TestClass>Definition (isTestSuiteBeanPresent); if the annotation processor did not run the adapters throw with MISCONFIGURED_MESSAGE, and if the definition exists but @Requires fails the test is skipped with DISABLED_MESSAGE.
    - Opus: supported, `test-junit5/src/main/java/io/micronaut/test/extensions/junit5/MicronautJunit5Extension.java:350`. If isTestSuiteBeanPresent (core line 590, checks prefix+'Definition' and prefix+'$Definition') returns false the extension throws with MISCONFIGURED_MESSAGE; otherwise the test is disabled with DISABLED_MESSAGE. Spock does the same at line 96.
    - Sonnet: contradicted, `test-kotest5/src/main/kotlin/io/micronaut/test/extensions/kotest5/MicronautKotest5Extension.kt:37`. isTestSuiteBeanPresent does check the $<Class>Definition and $<Class>$Definition names. But the Kotest adapter never throws MISCONFIGURED_MESSAGE and never uses DISABLED_MESSAGE; it just returns TestResult.Ignored. Spock throws MISCONFIGURED_MESSAGE (MicronautSpockExtension.java:97) but skips features with no DISABLED_MESSAGE. Only the JUnit5 extension (MicronautJunit5Extension.java:352-354) does both.
    - [ ] the Opus verdict is right   [ ] it is wrong

### Supported by both verifiers

31. **micronaut-starter/interfaces.md**: The endpoint `GET /diff/{type}/feature/{feature}` in DiffController returns a text diff for a single feature.
    - Opus: supported, `starter-api/src/main/java/io/micronaut/starter/api/diff/DiffController.java:88`. Under @Controller("/diff"), the route /{type}/feature/{feature} produces text/plain and diffs the single feature passed in.
    - Sonnet: supported, `starter-api/src/main/java/io/micronaut/starter/api/diff/DiffController.java:88`. The controller is mapped to `/diff` and the method to `/{type}/feature/{feature}`. diffFeature returns a text/plain String diff for the single feature.
    - [ ] the Opus verdict is right   [ ] it is wrong

32. **micronaut-security/components/session-and-csrf.md**: CSRF tokens produced by the generators in the generator package have the form hmac.randomValue, made of Base64 parts joined by '.'.
    - Opus: supported, `security-csrf/src/main/java/io/micronaut/security/csrf/generator/DefaultCsrfTokenGenerator.java:81-85`. The token is hmac + HMAC_RANDOM_SEPARATOR (".", CsrfHmacTokenGenerator.java:34) + randomValue. The random value is URL-safe Base64 and the HMAC is Base64 HMAC-SHA256, or an empty string when no secret key is set.
    - Sonnet: supported, `security-csrf/src/main/java/io/micronaut/security/csrf/generator/DefaultCsrfTokenGenerator.java:85`. Returns hmac + HMAC_RANDOM_SEPARATOR (".") + randomValue. The random value is Base64-URL encoded, and the interface doc (CsrfHmacTokenGenerator.java:32) says the HMAC is Base64 too.
    - [ ] the Opus verdict is right   [ ] it is wrong

33. **micronaut-build/architecture.md**: In the plugin layering, the common plugin (MicronautBuildCommonPlugin) applies base, java-base and quality-checks, and base-module applies common, publishing and binary-compatibility-check.
    - Opus: supported, `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBuildCommonPlugin.groovy:25`. The common plugin applies MicronautBasePlugin, MicronautQualityChecksParticipantPlugin and (line 112) MicronautBuildJavaBasePlugin, the project's own java-base plugin; MicronautBaseModulePlugin lines 24-27 apply the common, publishing and binary-compatibility plugins.
    - Sonnet: supported, `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBuildCommonPlugin.groovy:25`. The common plugin applies MicronautBasePlugin, MicronautQualityChecksParticipantPlugin and (in configureJavaPlugin) MicronautBuildJavaBasePlugin. MicronautBaseModulePlugin.groovy:24-27 applies common, publishing and binary compatibility.
    - [ ] the Opus verdict is right   [ ] it is wrong

34. **micronaut-json-schema/interfaces.md**: The Maven goal `micronaut-json-schema:generate-from-json-schema-sources` runs in phase `generate-sources` and is inert unless `jsonSchemaRecords.skip=false`.
    - Opus: supported, `json-schema-maven-plugin/src/main/java/io/micronaut/jsonschema/maven/GenerateFromJsonSchemaSourcesMojo.java:132`. The Mojo has defaultPhase GENERATE_SOURCES (line 42), and the jsonSchemaRecords.skip parameter defaults to true.
    - Sonnet: supported, `json-schema-maven-plugin/src/main/java/io/micronaut/jsonschema/maven/GenerateFromJsonSchemaSourcesMojo.java:42`. Mojo name generate-from-json-schema-sources with defaultPhase GENERATE_SOURCES; skip property jsonSchemaRecords.skip defaults to true (line 132).
    - [ ] the Opus verdict is right   [ ] it is wrong

35. **micronaut-mcp/components/clients.md**: McpClientFactory initializes clients eagerly when created; on an event-loop thread initialization is moved to the blocking executor, and if it fails later the bean is destroyed and the claim released so the next lookup retries.
    - Opus: supported, `micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk/McpClientFactory.java:317`. Clients initialize when created, and on a non-blocking thread the work moves to the blocking scheduler; initializationFailed then destroys the bean registration and releases the claim so the next lookup creates it again.
    - Sonnet: supported, `micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk/McpClientFactory.java:215-228,317-330`. Clients are initialized when created. On a non-blocking thread, initialization is moved to the blocking scheduler. A later failure calls initializationFailed, which destroys the bean and releases the claim so the next lookup creates the client again.
    - [ ] the Opus verdict is right   [ ] it is wrong

36. **micronaut-validation/components/validator-runtime.md**: DefaultConstraintValidatorContext.findGroupSequences uses Default when no groups are requested, honours @GroupSequence on the bean class and on group interfaces, and its results are cached in DefaultValidator.findGroupSequencesCache.
    - Opus: supported, `validation/src/main/java/io/micronaut/validation/validator/DefaultConstraintValidatorContext.java:256`. DEFAULT_GROUPS is Default.class (line 61), @GroupSequence is read on the bean class (line 264) and on group interfaces (line 308), and results go into defaultValidator.findGroupSequencesCache, though only when the context uses the default groups.
    - Sonnet: supported, `validation/src/main/java/io/micronaut/validation/validator/DefaultConstraintValidatorContext.java:262`. Handles @GroupSequence on class and group interfaces, Default groups, and caches in defaultValidator.findGroupSequencesCache (lines 256, 286).
    - [ ] the Opus verdict is right   [ ] it is wrong
