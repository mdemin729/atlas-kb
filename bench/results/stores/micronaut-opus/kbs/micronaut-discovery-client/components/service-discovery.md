---
title: Service discovery and registration (shared base)
summary: Provider-neutral base classes in io.micronaut.discovery.client - discovery server configuration, server instance lists, DNS TXT lookup, and the registration/deregistration template used by Consul and Eureka.
order: 20
sources:
  - discovery-client/src/main/java/io/micronaut/discovery/client/DiscoveryClientConfiguration.java
  - discovery-client/src/main/java/io/micronaut/discovery/client/DiscoveryServerInstanceList.java
  - discovery-client/src/main/java/io/micronaut/discovery/client/registration/DiscoveryServiceAutoRegistration.java
  - discovery-client/src/main/java/io/micronaut/discovery/client/EndpointUtil.java
  - discovery-client/src/main/java/io/micronaut/discovery/client/DnsResolver.java
  - discovery-client/src/main/java/io/micronaut/discovery/client/ClientUtil.java
---

# Service discovery and registration (shared base)

`io.micronaut.discovery.client` holds the abstractions that both the [Consul](consul.md) and [Eureka](eureka.md) integrations extend. They sit on top of SPIs from Micronaut core's `micronaut-discovery-core` (`DiscoveryClient`, `ServiceInstanceList`, `AutoRegistration`, `RegistrationConfiguration`, `DiscoveryConfiguration`).

## Class map

```mermaid
classDiagram
    class HttpClientConfiguration
    class DiscoveryClientConfiguration {
        host
        port
        secure
        shouldUseDns
        contextPath
        defaultZone
        zones
        getDiscovery()
        getRegistration()
    }
    class ConsulConfiguration
    class EurekaConfiguration
    class DiscoveryServerInstanceList {
        getInstances()
        onApplicationEvent(ServerStartupEvent)
    }
    class ConsulServiceInstanceList
    class EurekaServiceInstanceList
    class AutoRegistration
    class DiscoveryServiceAutoRegistration {
        performRegistration()
        performDeregistration()
    }
    class ConsulAutoRegistration
    class EurekaAutoRegistration

    HttpClientConfiguration <|-- DiscoveryClientConfiguration
    DiscoveryClientConfiguration <|-- ConsulConfiguration
    DiscoveryClientConfiguration <|-- EurekaConfiguration
    DiscoveryServerInstanceList <|-- ConsulServiceInstanceList
    DiscoveryServerInstanceList <|-- EurekaServiceInstanceList
    AutoRegistration <|-- DiscoveryServiceAutoRegistration
    DiscoveryServiceAutoRegistration <|-- ConsulAutoRegistration
    DiscoveryServiceAutoRegistration <|-- EurekaAutoRegistration
```

## DiscoveryClientConfiguration

`DiscoveryClientConfiguration` (`discovery-client/src/main/java/io/micronaut/discovery/client/DiscoveryClientConfiguration.java`) extends Micronaut's `HttpClientConfiguration`, so each discovery server gets its own HTTP client settings (timeouts, pool, SSL). It adds:

| Property | Default | Meaning |
|---|---|---|
| `host` | `localhost` | Discovery server host |
| `port` | `-1` (subclasses set 8500 / 8761) | Discovery server port |
| `secure` | `false` | Use `https` when building the URL from host/port |
| `default-zone` | empty | List of server URLs (converted to `ServiceInstance`s) |
| `zones` | empty | Map of zone name → URLs (instances tagged with that zone) |
| `context-path` | none | Path prefix used when building DNS-derived URLs |
| `should-use-dns` | `false` | `@Experimental`: resolve servers via DNS TXT records |

`getServiceId()` returns `micronaut.application.name`, used by registration and by legacy Consul config lookup.

## DiscoveryServerInstanceList

`DiscoveryServerInstanceList` is a `ServiceInstanceList` that tells Micronaut where the discovery server itself lives (service id `consul` or `eureka`), so the provider's `@Client(id = ...)` can reach it. `getInstances()` resolves in this order:

1. If `should-use-dns` is on and the server has started (`ServerStartupEvent` captured), URLs from `EndpointUtil.getServiceUrlsFromDNS`.
2. Otherwise `default-zone` + `zones` if any are configured.
3. Otherwise a single `http(s)://{host}:{port}` instance.

It has `HIGHEST_PRECEDENCE` order. Because it reads configuration on each call, a refreshed configuration changes the target at runtime (noted in `ConsulServiceInstanceList` Javadoc).

### DNS lookup
`EndpointUtil` (adapted from Eureka's endpoint logic) queries `txt.{region}.{host}` for zone CNAMEs, then `txt.{zoneCname}` for server hosts, orders the client's own zone first, randomises servers within the list, and builds `http://{host}:{port}/{context-path}/` URLs. `DnsResolver` performs TXT lookups with JNDI (`com.sun.jndi.dns.DnsContextFactory`, provider `dns:`). Region comes from instance metadata `region` and zone from `micronaut.application.instance.zone`; both default to `default` (`EndpointUtil.java:50-51`).

## DiscoveryServiceAutoRegistration

`DiscoveryServiceAutoRegistration` (`discovery-client/src/main/java/io/micronaut/discovery/client/registration/DiscoveryServiceAutoRegistration.java`) extends core's `AutoRegistration` (which drives `register`, `pulsate`, `deregister` from server startup, heartbeat and shutdown events) and adds two templates:

- `performRegistration(discoveryService, registration, instance, publisher)`: subscribes to the provider call, applies `registration.timeout` if set, logs success, sets `registered=true` on completion. On error it logs (including the response body for 400s) and, when `registration.fail-fast` is true and the instance is an `EmbeddedServerInstance`, **stops the embedded server**.
- `performDeregistration(...)`: with `fail-fast` it blocks (`blockFirst()`) so shutdown waits for deregistration; otherwise it subscribes asynchronously. Either way `registered` becomes false.

## ClientUtil

`ClientUtil` computes property-source names from file/key names and active environments (e.g. `application[dev]`), used by the legacy Consul `ConfigurationClient` (see [Distributed configuration](distributed-configuration.md)).
