---
title: Runtime flows
summary: Sequence diagrams for the main scenarios - compile-time schema generation, validating a value against a type's schema, record generation from Oracle, and configuration validation via CLI.
order: 80
sources:
  - json-schema-processor/src/main/java/io/micronaut/jsonschema/visitor/JsonSchemaVisitor.java
  - json-schema-validator/src/main/java/io/micronaut/jsonschema/validation/DefaultJsonSchemaValidator.java
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/records/JsonSchemaRecordsPipeline.java
  - json-schema-configuration-validator/src/main/java/io/micronaut/jsonschema/configuration/validator/cli/ConfigurationJsonSchemaValidatorCli.java
---

# Runtime flows

## 1. Compile time: `@JsonSchema` bean to schema file

```mermaid
sequenceDiagram
  participant javac as Compiler
  participant vis as JsonSchemaVisitor
  participant ctx as JsonSchemaContext
  participant agg as Aggregators
  participant fs as META-INF output
  javac->>vis: visitClass(SalesItem)
  vis->>ctx: get or createDefault(options)
  vis->>vis: createTopLevelSchema
  vis->>vis: setSchemaType and bean properties
  vis->>agg: Jackson, Validation, Documentation addInfo
  vis->>fs: write schemas/sales-item.schema.json
```

The visitor shares one `JsonSchemaContext` per compilation through the visitor context, so a type referenced from several beans becomes a single schema plus `$ref`s. See [Processor](components/processor.md).

## 2. Run time: validate a value against a type's schema (built-in validator)

```mermaid
sequenceDiagram
  participant app as Application code
  participant v as DefaultJsonSchemaValidator
  participant l as JsonSchemaClassPathResourceLoader
  participant e as JsonSchemaEngine
  participant r as ClasspathSchemaRetriever
  app->>v: validate(salesItem, SalesItem.class)
  v->>v: typeSchemaCache lookup
  alt not cached
    v->>l: jsonSchemaStringForClass(SalesItem)
    l-->>v: schema JSON text
    v->>e: compile(schema node)
    e->>r: retrieve referenced URIs
    r-->>e: JsonNode from classpath
    e-->>v: CompiledJsonSchema
  end
  v->>v: JsonMapper writeValueToTree(salesItem)
  v->>e: validate(compiled, tree)
  e-->>v: List of ValidationMessage
  v-->>app: Set of ValidationMessage
```

Meta-schemas at `json-schema.org` are served from bundled resources, never the network. With `micronaut-json-schema-validator-networknt` on the classpath the same call goes to `NetworkNtJsonSchemaValidator` instead. See [Validator runtime](components/validator.md).

## 3. Build time: generate records from an Oracle database

```mermaid
sequenceDiagram
  participant b as Gradle task or Maven goal
  participant p as JsonSchemaRecordsPipeline
  participant prov as Oracle provider
  participant db as Oracle DB
  participant cache as schemaCacheDir
  participant g as SourceGenerator
  b->>p: execute(config)
  loop each configured source
    p->>prov: discover(context, source)
    prov->>db: query USER or ALL or DBA dictionary view
    db-->>prov: names and JSON schemas
    prov-->>p: DiscoveryResult
  end
  p->>cache: write sources/name/NAME.schema.json
  p->>p: plan types and check NAME_COLLISION
  loop each plan
    p->>g: generate(config, preparedSchema)
    g-->>p: generated file and warnings
  end
  p->>cache: write manifest.json
  p-->>b: Result(manifestPath, generatedTypes)
```

The build tool then adds `outputDir` to the compile sources. See [Records pipeline](components/records-pipeline.md).

## 4. CI: validate application configuration with the CLI

```mermaid
sequenceDiagram
  participant ci as CI job
  participant cli as ConfigurationJsonSchemaValidatorCli
  participant f as JsonSchemaConfigurationValidator
  participant env as Micronaut Environment
  participant val as ConfigurationJsonSchemaValidator
  participant rep as Reporters
  ci->>cli: --classpath cp --env test --out dir
  cli->>f: forClasspath(cp, envs)
  f->>env: start with URLClassLoader
  f->>val: validate(classLoader, environment)
  val-->>f: Set of ConfigurationError
  opt validate-dependency-injection
    cli->>cli: DependencyInjectionConfigurationValidator validate
  end
  cli->>rep: write configuration-errors.json and html
  cli-->>ci: exit 0, 1 or 2
```

At application run time the same validator is invoked lazily by `DefaultConfigurationErrors` when the `configurationerrors` endpoint or `configuration` health indicator is read. See [Configuration validator](components/configuration-validator.md).
