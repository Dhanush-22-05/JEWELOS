# Upgrade Summary: JewelOS Spring Backend (20261004163300)

- **Completed**: 2026-10-04
- **Performed by**: acer
- **Goal**: Upgrade Java runtime/compiler target from 21 to 25 LTS
- **Status**: Completed

## Changes

- Updated `spring-backend/jewelos-backend/pom.xml` Java version property from 21 to 25.
- Updated the Java requirement in `spring-backend/jewelos-backend/README.md` to Java 25.
- Retained Spring Boot 4.0.8 and Maven Wrapper 3.9.16; no dependency or source-code changes were needed.
- Version control was unavailable because the workspace is not a Git repository, so changes remain uncommitted.

## Verification

| Validation | Runtime | Result |
| ---------- | ------- | ------ |
| Baseline `clean compile test-compile` | Java 21.0.12.1 | Passed |
| Baseline `clean test` | Java 21.0.12.1 | 47 tests passed |
| Target `clean test-compile` | Java 25.0.2 | Passed |
| Final `clean test` | Java 25.0.2 | 48/48 tests passed |
| Final `clean verify -Djacoco.skip=false` | Java 25.0.2 | Passed |
| Bytecode check | Java 25.0.2 | Major version 69 |

The target runtime is Java 25.0.2 LTS. The final test report contains 15 suites, 48 tests, and no failures or errors. The opt-in PostgreSQL integration test class executed zero tests because no isolated test database URL was configured. JaCoCo coverage metrics were unavailable because the Maven project does not configure a JaCoCo plugin.

## CVE Scan

Scanned the nine resolved direct dependencies, including runtime and test dependencies. No known CVEs requiring fixes were found; no dependency changes were made.

## Notes

- A Mockito dynamic-agent warning is emitted by the existing test setup but does not fail tests.
- The first optional `clean verify` invocation was rejected because PowerShell split the unquoted `-Djacoco.skip=false` argument; quoting it fixed the invocation, and the corrected verification passed.
- No remaining Java 21 target references were found in backend project source/configuration/documentation outside generated build output.
