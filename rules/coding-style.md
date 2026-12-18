---
description: Read before writing or modifying source code.
---

# Coding

Write clean, idiomatic code that humans can maintain.
Follow ecosystem and project conventions.
Write new standalone CLI tools in Rust, not JavaScript, TypeScript, or Python.
Keep host-specific adapters and browser code separate from the Rust CLI implementation.
Around 400 lines per file or 50 per function, check whether the code is still easy to follow. These are signals, not limits.
Keep related behavior together. Extract code when it clarifies a responsibility, eliminates real duplication, or makes the flow easier to follow.
Use simple control flow and focused modules.
Prefer immutability.
Remove code made unused by the change; do not perform unrelated cleanup.
Change generated code at its source and regenerate it.
Investigate relevant failures and flaky tests.
Reproduce problems with the smallest meaningful case.

## Smallest complete change

Implement the behavior agreed with the user and follow existing project requirements.
Keep the implementation as simple and concise as possible without making it harder to understand.
Reuse code with equivalent behavior rather than duplicating it.
Do not add branches, fallbacks, or other handling solely for hypothetical edge cases.
If evidence reveals an important case beyond the agreed scope, confirm the required behavior with the user before adding it.
Inspect affected callers, tests, fixtures, configuration, and exports.
Prefer the first suitable option:

1. Existing repository code and conventions.
2. Standard library or native platform features.
3. Dependencies already present in the project.
4. Small new code that fits the existing structure.

Check behavior, errors, ownership, lifecycle, and dependencies before reusing code.
A smaller diff is not complete if requested behavior or integration is missing.
Do not add speculative features, abstractions, configuration, or dependencies.
Preserve validation, error handling, security, and accessibility when moving or simplifying code.
Choose readable, complete solutions rather than minimizing line count.

## Terraform

Never hardcode values for pre-existing infrastructure in Terraform blocks.
Look up existing resources using `data` blocks and reference their attributes.
