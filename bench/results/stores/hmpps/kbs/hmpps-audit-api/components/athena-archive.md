---
title: S3 and Athena archive
summary: How audit events become Parquet files in S3, how Glue partitions are added or repaired, how Athena queries are built safely and paged, and the configuration each type uses.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/AuditS3Client.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/AuditParquetWriter.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/AuditAthenaClient.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/AthenaPartitionRepairService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/config/AthenaPropertiesConfig.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/config/AWSConfig.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/config/SchemaConfig.kt
  - src/main/resources/audit_event.avsc
  - scripts/query-audit-events/query-audit-events.sh
---

# S3 and Athena archive

The archive is the long-term, queryable copy of staff and prisoner audit events. It uses AWS S3 for storage, a Glue catalog table for schema and partitions, and Athena for SQL. The Glue database, table and workgroup are provisioned outside this repository; only their names are injected through secrets.

## AWS clients

`AWSConfig` (active on every profile except `test`) builds an `S3Client`, using `DefaultCredentialsProvider`, and an `AthenaClient` in `aws.region` (`eu-west-2`). Credentials come from the pod's environment and service account `hmpps-audit-api`. How IAM is bound is not shown in this repository.

## Per-type configuration

`AthenaPropertiesConfig` creates one `AthenaProperties` bean per `AuditEventType`. `AthenaPropertiesFactory.getProperties(type)` returns it.

| Type | `s3BucketName` | `databaseName` / `tableName` / `workGroupName` / `outputLocation` |
|---|---|---|
| `STAFF` | `aws.s3.auditBucketName` (`HMPPS_S3_AUDIT_BUCKET_NAME`) | `aws.athena.database` / `table` / `workgroup` / `outputLocation` |
| `PRISONER` | `aws.s3.prisonerAuditBucketName` (`HMPPS_S3_PRISONER_AUDIT_BUCKET_NAME`) | `aws.athena.prisonerDatabase` / `prisonerTable` / … |
| `PERSON_ON_PROBATION` | `""` | all `""` |

In `application.yml` the `prisoner*` Athena keys resolve to the **same** `HMPPS_GLUE_*`/`HMPPS_ATHENA_*` variables as staff. See the note in [Interfaces](../interfaces.md#required-configuration-environment-variables).

## Parquet format

All Parquet files are written by `AuditParquetWriter` with the Avro schema `src/main/resources/audit_event.avsc`, which `SchemaConfig` loads as a bean. Writes are Snappy-compressed and run in `OVERWRITE` mode through a local file and a Hadoop `Configuration`.

| Avro field | Type |
|---|---|
| `id` | nullable string (writer rejects null) |
| `what`, `when` | string (`when` is ISO-8601 `Instant.toString()`) |
| `operationId`, `subjectId`, `subjectType`, `correlationId`, `who`, `service`, `details` | nullable string |

## S3 object layouts

Two layouts coexist:

| Producer | Key | Time zone for date parts |
|---|---|---|
| Per-event save (`AuditS3Client.save`) | `year=<y>/month=<m>/day=<d>/user=<who>/<id>.parquet` | `ZoneId.systemDefault()` |
| Daily consolidation (`generateFilename(type, date)`) | `<type lowercase>/year=<y>/month=<m>/day=<d>/audit-events.parquet` | UTC |

Months and days are not zero-padded. Uploads carry a `Content-MD5` header. `AuditS3Client` also provides `download` (returns `false` on `NoSuchKeyException`) and `delete`. The dev consolidation tests use both.

The consolidation layout has a type prefix and no `user=` partition. It therefore does not match the partition scheme used by `addPartitionForEvent`. How Athena reads consolidated files is not determined from the repository. See [Daily consolidation](consolidation.md).

## Partition registration

After each per-event S3 write, `AuditAthenaClient.addPartitionForEvent` runs:

```sql
ALTER TABLE <db>.<table>
ADD IF NOT EXISTS PARTITION (year=<y>, month=<m>, day=<d>, user='<who>')
LOCATION 's3://<bucket>/year=<y>/month=<m>/day=<d>/user=<who>/'
```

DDL cannot take Athena parameters, so `who` is escaped by doubling single quotes. A null `who` becomes the string `null`. The call fires the query and does not wait for it to finish.

As a safety net, `AthenaPartitionRepairService` runs `MSCK REPAIR TABLE <db>.<table>;`:

- on demand via `POST /audit/{auditEventType}/partition-repair`;
- on a schedule, `@Scheduled(cron = "0 0 0 1 * *")` (midnight on the 1st of each month), once for `STAFF` and once for `PRISONER`, but only when `hmpps.repository.saveToS3Bucket` is true.

The scheduled jobs run on every replica; the code has no leader election.

## Building a query

`AuditAthenaClient.triggerQuery(filter, type)` builds a query like this:

```sql
SELECT * FROM <db>.<table>
WHERE ((year = '2025' AND month = '3' AND day = '1') OR ... one clause per day ...)
  AND DATE(from_iso8601_timestamp("when")) BETWEEN DATE '<start>' AND DATE '<end>'
  AND user = ?          -- if who
  AND subjectId = ?     -- if subjectId
  AND subjectType = ?   -- if subjectType
  AND service IN (?, ?) -- unless caller has all-services
```

- The partition predicate lists every day in the range. Long ranges therefore produce long SQL; the code sets no upper bound.
- The `who` filter matches the **partition column** `user`, not the `who` data column.
- User-controlled strings go only into `executionParameters`. Date values come from validated `LocalDate`s.
- With no authorised services, the query becomes `SELECT * … WHERE 1 = 0;`.

The query starts in the type's workgroup and output location, and the response returns the execution id with state `QUEUED`.

## Fetching results

`getQueryResults(id)` reads `GetQueryExecution` and returns the state and `totalExecutionTimeInMillis`. `getAuditEventsQueryResults(id)` additionally pages through `GetQueryResults` with `nextToken` when the state is `SUCCEEDED`. It skips the header row of each page and maps columns by their lower-cased Athena names (`operationid`, `subjectid`, …) into `AuditDto`. A row without `when` throws `IllegalArgumentException`.

Dropping the first row of **every** page assumes Athena repeats the header on each page. Athena only includes the header row on the first page, so the first row of pages after the first may be lost. This is not confirmed by tests in the repository.

## Ad-hoc querying script

`scripts/query-audit-events/query-audit-events.sh` runs the same kind of Athena query from a shell with the AWS CLI, by `id` or by `year/month/day/user`. It writes results to `s3://<bucket>/query_results/`. `generate-echo-command-for-service-pod.sh` helps copy it into a pod. Usage instructions are on an internal Confluence page linked from its README.
