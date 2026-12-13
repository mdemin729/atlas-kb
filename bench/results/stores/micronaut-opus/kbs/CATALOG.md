# Knowledge base catalog

Each knowledge base is a folder `<id>/` with an `index.md` (what it is, and every page with a one-line summary) and a `kb.json` (provenance; for a repository also the interfaces it provides and consumes).

The catalog is a hierarchy. A system knowledge base describes how several repositories work together; it follows one architecture template (C4 model, arc42 or 4+1 views), which decides its page names, and `index.md` and `integration.md` exist in all of them. The repositories of a system are listed under it by id only: the system's `index.md` says what each one is, and `<id>/index.md` is the repository's own entry page. Start from a system for a question that spans repositories, and from a repository for a question about one codebase.

## Systems

- [Micronaut build and tooling](micronaut-build-and-tooling/index.md) — `micronaut-build-and-tooling/` — What builds, generates and tests Micronaut projects: the shared build scripts, the Gradle plugin, the platform BOM, the starter, source generators, test utilities, OpenAPI and JSON schema generation. (C4 model)
  - Repositories: `micronaut-build/`, `micronaut-gradle-plugin/`, `micronaut-platform/`, `micronaut-starter/`, `micronaut-sourcegen/`, `micronaut-test/`, `micronaut-openapi/`, `micronaut-json-schema/`
- [Micronaut cloud integrations and observability](micronaut-cloud-integrations-and-observability/index.md) — `micronaut-cloud-integrations-and-observability/` — The Micronaut modules that connect an application to its surroundings: AWS, service discovery, Kafka, Micrometer metrics, distributed tracing and MCP. (C4 model)
  - Repositories: `micronaut-aws/`, `micronaut-discovery-client/`, `micronaut-kafka/`, `micronaut-micrometer/`, `micronaut-tracing/`, `micronaut-mcp/`
- [Micronaut core runtime and web](micronaut-core-runtime-and-web/index.md) — `micronaut-core-runtime-and-web/` — The Micronaut framework core and the modules that extend its HTTP and runtime layer: servlet containers, Reactor, serialization, validation, sessions and security. (C4 model)
  - Repositories: `micronaut-core/`, `micronaut-servlet/`, `micronaut-reactor/`, `micronaut-serialization/`, `micronaut-validation/`, `micronaut-session/`, `micronaut-security/`
- [Micronaut data access](micronaut-data-access/index.md) — `micronaut-data-access/` — The Micronaut modules for persistence and caching: Micronaut Data, SQL database access, Redis and the cache abstraction. (C4 model)
  - Repositories: `micronaut-data/`, `micronaut-sql/`, `micronaut-redis/`, `micronaut-cache/`

