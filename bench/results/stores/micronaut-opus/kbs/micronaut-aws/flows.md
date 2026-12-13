---
title: Runtime flows
summary: Sequence diagrams - HTTP request through API Gateway into a controller, the custom-runtime event loop, a Secrets Manager config import, and a @FunctionClient Lambda invocation.
order: 110
sources:
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/payload1/ApiGatewayProxyRequestEventFunction.java
  - function-aws/src/main/java/io/micronaut/function/aws/HandlerUtils.java
  - function-aws-custom-runtime/src/main/java/io/micronaut/function/aws/runtime/AbstractMicronautLambdaRuntime.java
  - aws-secretsmanager/src/main/java/io/micronaut/aws/secretsmanager/imports/SecretsManagerPropertySourceImporter.java
  - aws-distributed-configuration/src/main/java/io/micronaut/aws/distributedconfiguration/imports/AwsConfigImportContextFactory.java
  - function-client-aws-v2/src/main/java/io/micronaut/function/client/aws/v2/AwsLambdaFunctionExecutor.java
---

# Runtime flows

All flows run inside a user's Micronaut application that depends on the relevant micronaut-aws modules.

## HTTP request through API Gateway

A REST API (payload v1) request handled by `ApiGatewayProxyRequestEventFunction` on the managed Java runtime. The v2 and ALB flows are identical with their own types.

```mermaid
sequenceDiagram
    participant client as HTTP client
    participant apigw as API Gateway
    participant lrt as Lambda Java runtime
    participant fn as ApiGatewayProxyRequestEventFunction
    participant h as ApiGatewayProxyEventHandler
    participant mn as Micronaut router and controller
    client->>apigw: GET /books/1
    apigw->>lrt: APIGatewayProxyRequestEvent
    Note over lrt,fn: cold start only - constructor builds context with environments function and lambda, eager singletons
    lrt->>fn: handleRequest(event, context)
    fn->>fn: HandlerUtils.configureWithContext registers Context beans and MDC
    fn->>h: exchange(event, new APIGatewayProxyResponseEvent)
    h->>h: wrap in ApiGatewayProxyServletRequest - URI, method, headers, base64 body
    h->>mn: route request through filters and controller
    mn-->>h: HttpResponse
    h-->>fn: ApiGatewayProxyServletResponse.getNativeResponse
    fn-->>lrt: APIGatewayProxyResponseEvent with status, headers, body or base64 body
    lrt-->>apigw: response
    apigw-->>client: HTTP response
```

Walkthrough: the expensive part (building the `ApplicationContext`) happens once per container in the handler constructor. Each invocation only re-registers the Lambda `Context` as a bean, adapts the event into a servlet-style request, and runs the standard Micronaut HTTP pipeline. Binary content types (per `BinaryTypeConfiguration`) are returned Base64-encoded. Details: [API Gateway proxy](components/api-gateway-proxy.md).

## Custom runtime event loop

A GraalVM native executable using `MicronautLambdaRuntime` as its main class on a `provided` runtime.

```mermaid
sequenceDiagram
    participant boot as bootstrap main
    participant rt as MicronautLambdaRuntime
    participant fn as ApiGatewayProxyRequestEventFunction
    participant api as Lambda Runtime API
    boot->>rt: main(args) then run(args)
    rt->>rt: read AWS_LAMBDA_RUNTIME_API
    rt->>fn: createRequestHandler(args) builds context with environment lambda
    rt->>rt: validateHandler and create HttpClient with no timeouts
    loop forever
        rt->>api: GET /2018-06-01/runtime/invocation/next with User-Agent
        api-->>rt: event body plus Lambda-Runtime headers
        rt->>rt: RuntimeContext from headers, Lambda-Runtime-Trace-Id to system property
        rt->>fn: handleRequest(event, runtimeContext)
        alt success
            fn-->>rt: response event
            rt->>api: POST /2018-06-01/runtime/invocation/requestId/response
        else exception
            rt->>api: POST /2018-06-01/runtime/invocation/requestId/error
        end
    end
    Note over rt,api: any setup failure posts to /2018-06-01/runtime/init/error
```

Walkthrough: the runtime replaces the AWS-provided Java runtime client. It reuses the same handler classes as the managed runtime, which is why `function-aws-api-proxy` is a `compileOnly` dependency. Details: [Custom runtime](components/custom-runtime.md).

## Configuration import from Secrets Manager

Application configuration contains `micronaut.config.import=aws-secretsmanager:///config/myapp`.

```mermaid
sequenceDiagram
    participant env as Micronaut Environment
    participant imp as SecretsManagerPropertySourceImporter
    participant fac as AwsConfigImportContextFactory
    participant child as Child ApplicationContext
    participant sm as AWS Secrets Manager
    env->>imp: import declaration with path /config/myapp
    imp->>imp: parse credentials, region, retry options
    imp->>fac: build(environment, providerProperties with aws.secretsmanager.enabled true)
    fac->>child: start restricted context, legacy config clients disabled
    imp->>child: getBean SecretsManagerClient, JsonMapper, SecretsManagerConfiguration
    loop pages of ListSecrets filtered by name /config/myapp
        imp->>sm: ListSecrets
        imp->>sm: GetSecretValue per secret
    end
    imp->>imp: parse each secret JSON, apply aws.secretsmanager.secrets prefixes
    imp->>child: close
    imp-->>env: PropertySource awssecretsmanager-/config/myapp
```

Walkthrough: the import runs before the main context exists, so it needs its own minimal context to get configured SDK clients and credentials. Failures become `ConfigurationException` unless the import is `optional`; the retryable base class applies retry settings. Parameter Store imports follow the same pattern with `SsmAsyncClient`. Details: [Distributed configuration](components/distributed-configuration.md).

## Invoking a Lambda with @FunctionClient

```mermaid
sequenceDiagram
    participant app as Application code
    participant fc as FunctionClient proxy
    participant ex as AwsLambdaFunctionExecutor
    participant lam as AWS Lambda
    app->>fc: call interface method
    fc->>ex: choose(definition) then invoke(definition, input, outputType)
    ex->>ex: JsonMapper serialises input to SdkBytes
    alt reactive return type
        ex->>lam: LambdaAsyncClient.invoke on blocking executor
    else blocking return type
        ex->>lam: LambdaClient.invoke
    end
    lam-->>ex: InvokeResponse with statusCode and payload
    ex->>ex: status 300 or higher raises FunctionExecutionException
    ex-->>app: payload decoded with JsonMapper
```

Details: [Lambda function client](components/lambda-function-client.md).
