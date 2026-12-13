---
title: Runtime flows
summary: Sequence diagrams for an API Gateway request through function-aws-api-proxy, the custom runtime invocation loop, and configuration loading from Secrets Manager.
order: 70
sources:
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/payload1/ApiGatewayProxyRequestEventFunction.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/AbstractMicronautLambdaRuntime.java
  - aws-distributed-configuration/src/main/java/io/micronaut/aws/distributedconfiguration/AwsDistributedConfigurationClient.java
---

# Runtime flows

## API Gateway request on Lambda (JVM runtime)

```mermaid
sequenceDiagram
    participant gw as API Gateway
    participant lam as Lambda runtime
    participant fn as ApiGatewayProxyRequestEventFunction
    participant h as ServletHttpHandler
    participant ctl as Micronaut controller
    gw->>lam: invoke with APIGatewayProxyRequestEvent
    lam->>fn: handleRequest(event, context)
    fn->>fn: HandlerUtils.configureWithContext
    fn->>h: exchange(event, new response)
    h->>ctl: route and invoke
    ctl-->>h: HttpResponse
    h-->>fn: native APIGatewayProxyResponseEvent
    fn-->>lam: response event
    lam-->>gw: response
```

The `ApplicationContext` is created once in the constructor (cold start) using `LambdaApplicationContextBuilder`; warm invocations only run `handleRequest`.

## Custom runtime loop

```mermaid
sequenceDiagram
    participant rt as AbstractMicronautLambdaRuntime
    participant api as Lambda Runtime API
    participant hd as RequestHandler
    rt->>api: GET /2018-06-01/runtime/invocation/next
    api-->>rt: event JSON plus request id headers
    rt->>hd: handleRequest(event, RuntimeContext)
    alt success
        rt->>api: POST /2018-06-01/runtime/invocation/id/response
    else exception
        rt->>api: POST /2018-06-01/runtime/invocation/id/error
    end
```

`run()` loops forever (`loopUntil = url -> true`). Initialization failures go to `/2018-06-01/runtime/init/error`.

## Configuration loading

```mermaid
sequenceDiagram
    participant app as Micronaut Environment
    participant cc as AwsDistributedConfigurationClient
    participant kv as KeyValueFetcher
    participant aws as Secrets Manager
    app->>cc: getPropertySources(environment)
    loop each resolution prefix
        cc->>kv: keyValuesByPrefix(prefix)
        kv->>aws: list and read secrets
        aws-->>kv: key values
    end
    cc-->>app: MapPropertySource, first prefix wins per key
```

See [Lambda functions](components/lambda-functions.md) and [Distributed configuration](components/distributed-configuration.md).
