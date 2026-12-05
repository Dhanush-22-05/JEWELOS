# Upgrade Plan: JewelOS Spring Backend (20261004163300)

- **Generated**: 2026-10-04 22:03 +05:30
- **HEAD Branch**: N/A
- **HEAD Commit ID**: N/A

> Version control is unavailable because `D:\JEWELOS` is not a Git repository; changes will remain uncommitted in the working directory.

## Available Tools

**JDKs**
- JDK 21.0.12.1: `C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot` (current project JDK, available for baseline)
- JDK 25.0.2: `C:\Program Files\Java\jdk-25.0.2` (target JDK, available)

**Build Tools**
- Maven Wrapper 3.9.16 (`.mvn/wrapper/maven-wrapper.properties`); use `mvnw.cmd`

## Guidelines

- Upgrade the Java runtime target to the latest LTS version.

> Note: You can add any specific guidelines or constraints for the upgrade process here if needed, bullet points are preferred.

## Options

- Working branch: N/A (version control unavailable)
- Run tests before and after the upgrade: true

## Upgrade Goals

- Java runtime/compiler target: 25 (latest LTS)

## Technology Stack

| Technology/Dependency | Current | Min Compatible Version | Why Incompatible |
| --------------------- | ------- | ---------------------- | ---------------- |
| Java | 21 | 25 | User requested Java 25 LTS |
| Spring Boot | 4.0.8 | 4.0.8 | No change required; current version supports the requested JDK generation |
| Maven Wrapper | 3.9.16 | 3.9.16 | Current wrapper is compatible with Java 25 |
| maven-compiler-plugin | Spring Boot parent managed | Current managed version | Uses the Maven compiler and JDK toolchain; no incompatible explicit pin found |
| JUnit / Spring Boot Test | Spring Boot 4.0.8 managed | Current managed version | No incompatible explicit version pin found |

## Derived Upgrades

- Set the Maven `java.version` property to `25` so compilation and the packaged runtime target Java 25.
- Update the backend README's Java requirement to Java 25 so the documented runtime matches the build.
- Keep Spring Boot 4.0.8 and Maven Wrapper 3.9.16; no compatibility-driven framework or build-tool upgrade is needed.

## Impact Analysis

### Dependency Changes

No dependency, plugin, or BOM changes are required. Spring Boot 4.0.8 and the Maven Wrapper 3.9.16 are retained.

### Source Code Changes

No Java source changes were identified. The compatibility scan found no internal JDK API imports, reflective access to JDK internals, or Java 21-specific runtime configuration requiring a Java 25 rewrite.

### Configuration Changes

| File | Property/Setting | Current | Required Change | Reason |
| ---- | ---------------- | ------- | --------------- | ------ |
| `pom.xml` | `properties/java.version` | `21` | Change to `25` | Sets the compiler/release target to the requested LTS runtime |

### CI/CD Changes

No project-specific CI/CD, container, or pipeline definitions were found under the Java project.

### Risks & Warnings

- Java 25 is newer than the existing runtime and could expose environment-specific test/runtime behavior. **Mitigation**: run baseline tests on Java 21, then perform a clean test-compile and full test run using JDK 25.
- External PostgreSQL integration tests may require a dedicated test URL and are opt-in. **Mitigation**: run the complete default test suite and report any integration test skipped due to missing test-only configuration; do not connect to production or non-disposable databases.

## Upgrade Steps

- Step 1: Setup Environment
  - **Rationale**: Confirm the installed target JDK and use the project's pinned Maven Wrapper.
  - **Changes to Make**: No project-file changes; select JDK 25 and Maven Wrapper 3.9.16 for upgrade verification.
  - **Verification**: `java -version` and `.\mvnw.cmd -version` under JDK 25; both report the target Java and Maven versions.
- Step 2: Setup Baseline
  - **Rationale**: Establish compilation and test results on the currently configured Java 21 runtime before changing the target.
  - **Changes to Make**: No project-file changes.
  - **Verification**: `.\mvnw.cmd clean compile test-compile -q` and `.\mvnw.cmd clean test -q` using JDK 21; record results.
- Step 3: Set Java 25 Runtime Target
  - **Rationale**: Apply the user-requested runtime target and keep the backend setup documentation accurate.
  - **Changes to Make**: Apply the Configuration Changes table and update Java version in `README.md`.
  - **Verification**: `.\mvnw.cmd clean test-compile -q` using JDK 25; production and test sources compile.
- Step 4: CVE Validation & Fix
  - **Rationale**: Check the resolved direct dependency set after the upgrade and address any reported vulnerabilities.
  - **Changes to Make**: Scan direct dependencies; change dependency versions only if the scan identifies a fixable vulnerability.
  - **Verification**: Extract direct resolved dependencies with Maven, run the dependency CVE scan, compile after any fixes, and re-scan.
- Step 5: Final Validation
  - **Rationale**: Verify the requested Java target and preserve application behavior on the target JDK.
  - **Changes to Make**: Resolve any upgrade-related test failures; no deferred workarounds or TODOs.
  - **Verification**: Using JDK 25, run `.\mvnw.cmd clean test-compile -q` and `.\mvnw.cmd clean test -q`; all tests pass (or meet the recorded baseline if a failure is proven pre-existing).
