---
title: Runtime flows
summary: Sequence diagrams for application start-up, publishing an event, receiving and failing a message through to the DLQ, whole-DLQ retry, and selective DLQ retry/delete.
order: 80
sources:
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsSqsConfiguration.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueService.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueFactory.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsTopic.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsErrorVisibilityHandler.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/telemetry/TraceExtractingMessageInterceptor.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/telemetry/TraceInjectingExecutionInterceptor.kt
---

# Runtime flows

## 1. Application start-up

```mermaid
sequenceDiagram
  participant spring as Spring context
  participant cfg as HmppsSqsConfiguration
  participant svc as HmppsQueueService
  participant tf as HmppsTopicFactory
  participant qf as HmppsQueueFactory
  participant aws as SQS SNS or LocalStack
  participant proxy as hmppsQueueContainerFactoryProxy
  spring->>cfg: bind and validate HmppsSqsProperties
  cfg->>svc: create hmppsQueueService
  svc->>tf: createHmppsTopics
  tf->>aws: createTopic (localstack only)
  tf->>spring: registerSingleton topicId-sns-client and topicId-health
  svc->>qf: createHmppsQueues with topics
  qf->>aws: createQueue DLQ then main queue with RedrivePolicy (localstack only)
  qf->>aws: subscribe queue to topic with FilterPolicy (localstack only)
  qf->>spring: registerSingleton sqs-client, sqs-dlq-client, sqs-listener-factory, health
  spring->>proxy: create with all HmppsQueueDestinationContainerFactory beans
  spring->>proxy: SqsBootstrapConfiguration builds containers for each SqsListener
```

Property validation fails fast. If a bean or health contributor with the target name already exists, it is reused instead of created. In AWS nothing is provisioned; queue URLs and ARNs are resolved lazily on first use.

## 2. Publishing an event to a topic

```mermaid
sequenceDiagram
  participant code as Service code
  participant topic as HmppsTopic.publish
  participant retry as RetryTemplate
  participant sns as SnsAsyncClient
  participant inj as TraceInjectingExecutionInterceptor
  participant aws as Amazon SNS
  code->>topic: publish(eventType, event)
  topic->>topic: build PublishRequest with eventType attribute
  topic->>retry: execute up to 4 attempts, exponential backoff from 1s
  retry->>sns: publish(request).get()
  sns->>inj: modifyRequest
  inj->>inj: start PRODUCER span PUBLISH eventType and inject traceparent
  inj-->>sns: request with trace attributes
  sns->>aws: Publish
  aws-->>code: PublishResponse with messageId
```

`HmppsQueue.sendMessage` is identical apart from `SendMessageRequest`, the optional `delayInSeconds` and `messaging.system=aws_sqs`.

## 3. Receiving a message, failure, and arrival on the DLQ

```mermaid
sequenceDiagram
  participant sqs as Amazon SQS queue
  participant cont as Listener container
  participant ext as TraceExtractingMessageInterceptor
  participant lst as SqsListener method
  participant err as HmppsErrorVisibilityHandler
  participant ai as TelemetryClient
  sqs->>cont: ReceiveMessage
  cont->>ext: intercept
  ext->>ext: find attributes, extract context, start CONSUMER span RECEIVE eventType
  cont->>lst: invoke with SnsMessage or String
  alt listener succeeds
    cont->>sqs: DeleteMessage (acknowledge)
  else listener throws
    cont->>err: setErrorVisibilityTimeout(message, queue)
    err->>err: choose timeouts list and index by receive count
    opt receiveCount reaches maxReceiveCount
      err->>ai: trackEvent eventType-sent-to-dlq with messageId and retryCommand
    end
    err->>sqs: ChangeMessageVisibility to next timeout
    Note over sqs: after maxReceiveCount deliveries the SQS redrive policy moves it to the DLQ
  end
  cont->>ext: afterProcessing, record error and end span
```

The library never moves messages to the DLQ itself; the queue's redrive policy does that. The library only spaces out the retries by changing visibility.

## 4. Retry all DLQs (CronJob)

```mermaid
sequenceDiagram
  participant cron as retry-dlq CronJob
  participant res as HmppsQueueResource
  participant svc as HmppsQueueService
  participant dlq as Amazon SQS DLQ
  cron->>res: PUT /queue-admin/retry-all-dlqs
  res->>svc: retryAllDlqs
  loop each configured queue with a DLQ
    svc->>dlq: GetQueueAttributes ApproximateNumberOfMessages
    opt count above zero
      svc->>dlq: StartMessageMoveTask from dlqArn to queueArn
      svc->>svc: trackEvent RetryDLQ
    end
  end
  res-->>cron: list of RetryDlqResult messagesFoundCount
```

The move task runs asynchronously in AWS after the response returns.

## 5. Selective retry or delete by messageId

```mermaid
sequenceDiagram
  participant op as Operator
  participant res as Queue admin resource
  participant svc as HmppsQueueService
  participant dlq as DLQ
  participant main as Main queue
  op->>res: GET search-dlq-messages with filter
  res-->>op: matching messages with messageId
  op->>res: PUT retry-dlq-messages or delete-dlq-messages with messageIds
  res->>res: validate at most 100 ids, 404 if dlqName unknown
  res->>svc: retryDlqMessagesByIds or deleteDlqMessagesByIds
  loop scan one message at a time until all ids found or scan ends
    svc->>dlq: ReceiveMessage max 1, visibility 1s, wait 2s
    opt messageId requested and retrying
      svc->>dlq: ChangeMessageVisibility 30s
      svc->>main: SendMessage same body and attributes
      svc->>dlq: DeleteMessage
    end
    opt messageId requested and deleting
      svc->>dlq: DeleteMessage, record failure per id
    end
  end
  svc-->>op: counts plus retried or deleted, notFound and failed ids
```

The scan stops after 3 consecutive empty receives or 3 consecutive duplicates. Its limit is the DLQ's approximate visible count when the call started. See [Queue admin endpoints](components/queue-admin.md#dlq-scanning-get-search-selective-retry-selective-delete).
