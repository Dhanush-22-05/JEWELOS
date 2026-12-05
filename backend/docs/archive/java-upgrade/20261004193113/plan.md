# Upgrade Plan: JewelOS Spring Backend (20261004193113)

- **Generated**: 2026-10-05 01:01 +05:30
- **HEAD Branch**: N/A
- **HEAD Commit ID**: N/A

> Version control is unavailable because `D:\JEWELOS` is not a Git repository; changes will remain uncommitted in the working directory.

## Available Tools

**JDKs**
- JDK 25.0.2: `C:\Program Files\Java\jdk-25.0.2` (requested latest LTS target, available)
- JDK 21.0.12.1: `C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot` (prior baseline JDK; not required for this already-upgraded project)

**Build Tools**
- Maven Wrapper 3.9.16 (`.mvn/wrapper/maven-wrapper.properties`); use `mvnw.cmd`

## Guidelines

- Upgrade the Java runtime to the latest LTS version.
- Auto-execution requested.

> Note: You can add any specific guidelines or constraints for the upgrade process here if needed, bullet points are preferred.

## Options

- Working branch: N/A (version control unavailable)
- Run tests before and after the upgrade: true

## Upgrade Goals

- Java runtime/compiler target: 25 (latest LTS)

## Technology Stack

| Technology/Dependency | Current | Min Compatible Version | Why Incompatible |
| --------------------- | ------- | ---------------------- | ---------------- |
| Java | 25 | 25 | User requested latest LTS; target is already configured |
| Spring Boot | 4.0.8 | 4.0.8 | Current parent manages dependencies and supports this target |
| Maven Wrapper | 3.9.16 | 3.9.16 | Existing wrapper is retained and used for reproducible builds |
| maven-compiler-plugin | Spring Boot parent managed | Current managed version | No explicit incompatible plugin version is pinned |
| Spring Boot Test/JUnit | Spring Boot 4.0.8 managed | Current managed versions | No incompatible explicit test dependency version is pinned |

## Derived Upgrades

- No further dependency or source upgrades are derived: the Maven `java.version` property and backend README already specify Java 25.
- Keep Spring Boot 4.0.8 and Maven Wrapper 3.9.16; no compatibility-driven changes are indicated.

## Impact Analysis

### Dependency Changes

No dependency, plugin, or BOM changes are required.

### Source Code Changes

No Java source changes are required. No Java 21 target or runtime references requiring migration were found in the backend module.

### Configuration Changes

| File | Property/Setting | Current | Required Change | Reason |
| ---- | ---------------- | ------- | --------------- | ------ |
| `pom.xml` | `properties/java.version` | `25` | None | Already targets the requested Java 25 runtime |

### CI/CD Changes

No CI/CD or container deployment definitions were found in the Java backend project requiring a Java-version update.

### Risks & Warnings

- The target is already configured, so this execution validates the existing Java 25 setup rather than changing project files. **Mitigation**: run clean compilation, the full default test suite, and dependency CVE validation with JDK 25.
- The PostgreSQL integration suite is opt-in and requires a dedicated isolated test database. **Mitigation**: run the default test suite without configuring production or non-disposable database access; report its execution count.
- JaCoCo is not configured in this Maven project, so coverage metrics may not be available. **Mitigation**: run Maven's clean verify lifecycle and report coverage as unavailable if no plugin produces it.

## Upgrade Steps

- Step 1: Setup Environment
  - **Rationale**: Confirm the installed Java 25 runtime and use the project's pinned Maven Wrapper.
  - **Changes to Make**: No project-file changes; use JDK 25.0.2 and Maven Wrapper 3.9.16.
  - **Verification**: `java -version` and `.\mvnw.cmd -version` under JDK 25; both report the expected versions.
- Step 2: Setup Baseline
  - **Rationale**: Record clean compilation and test results for the current project state before final validation.
  - **Changes to Make**: No project-file changes.
  - **Verification**: `.\mvnw.cmd clean compile test-compile -q` and `.\mvnw.cmd clean test -q` using JDK 25; compilation and tests pass.
- Step 3: Verify Existing Java 25 Target
  - **Rationale**: The requested target is already set; ensure the POM and user-facing backend requirement remain consistent.
  - **Changes to Make**: No change is needed in `pom.xml` or `README.md`; avoid unrelated edits.
  - **Verification**: Inspect `java.version` and the documented Java requirement; confirm both specify 25.
- Step 4: CVE Validation & Fix
  - **Rationale**: Check resolved direct dependencies for known vulnerabilities after confirming the requested runtime target.
  - **Changes to Make**: No dependency changes unless the scan reports an actionable CVE with an available fix.
  - **Verification**: Extract direct resolved dependencies, scan them, compile after any fixes, and re-scan.
- Step 5: Final Validation
  - **Rationale**: Verify Java 25 compilation and preserve behavior on the target runtime.
  - **Changes to Make**: Resolve any upgrade-related test failures; leave no deferred workarounds or TODOs.
  - **Verification**: Using JDK 25, run `.\mvnw.cmd clean test-compile -q`, `.\mvnw.cmd clean test -q`, and `.\mvnw.cmd clean verify '-Djacoco.skip=false' -q`; all tests pass.
