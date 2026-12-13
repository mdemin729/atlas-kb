---
title: Micronaut Discovery Client
summary: Micronaut library adding service discovery and registration (Consul, Eureka) and distributed configuration (Consul, Vault, Spring Cloud Config) to Micronaut applications.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---
# Micronaut Discovery Client

`io.micronaut.discovery:micronaut-discovery-client` (v5.2.0) integrates Micronaut applications with service discovery and distributed configuration systems. It registers the running app with Consul or Eureka, sends heartbeats, resolves other services' instances, and loads configuration from Consul KV, HashiCorp Vault or Spring Cloud Config Server.

The preferred configuration path is `micronaut.config.import` with `consul://`, `vault://` or `springcloud://` URIs. The older bootstrap `ConfigurationClient` approach remains but is deprecated. Consul KV changes can be watched via blocking queries.

Technologies: Java, Gradle (Micronaut build plugins), Micronaut HTTP client, Reactor, Spock tests, GraalVM native image support, Asciidoc docs.

```mermaid
flowchart LR
    app["Micronaut app"] --> lib["micronaut-discovery-client"]
    lib --> consul["Consul"]
    lib --> eureka["Eureka"]
    lib --> vault["Vault"]
    lib --> spring["Spring Cloud Config"]
```

## Pages

- [Architecture](architecture.md): modules, packages, design decisions and directory map.
- [Interfaces](interfaces.md): published artifacts and the external HTTP APIs and packages consumed.
- [Consul integration](components/consul.md): client, registration, heartbeat, discovery, watch.
- [Eureka integration](components/eureka.md): Eureka v2 client and registration.
- [Remote configuration](components/remote-config.md): config importers, legacy path, Vault and Spring Cloud Config.
- [Runtime flows](flows.md): registration, config import and watch sequences.
- [Development](development.md): build, test, CI and release.
