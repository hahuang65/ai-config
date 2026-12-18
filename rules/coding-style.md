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

Design for the project's actual users, environment, and supported workflows.
Use established conventions and data sources when they already answer the question.
Before adding, keeping, or optimizing a check, identify what required behavior it protects.

Preserve required behavior even in rare cases.
Report demonstrated regressions in required behavior regardless of how often they occur.

For safeguards beyond what is required, weigh likelihood under real usage, impact, and recovery cost.
A personal tool can tolerate an occasional retry that would be disruptive at production scale.
Do not add or propose optional handling for narrow timing windows or unusual usage unless the expected frequency or a credible serious consequence warrants it.
Handle material cases within scope without asking when the requirements or project conventions settle the response.
Ask the user to decide how to handle a case only when it matters in this environment and those sources do not settle the response.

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
