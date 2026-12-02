# Start with a Prompt

You do not need to install anything first. Open the project directory in a coding Agent that can read project files, copy the Prompt below, and add your task.

## Get started in 30 seconds

```text
You are my engineering collaborator. Read the current project to understand its structure and conventions, then restate my goal in one sentence.

My task is: [describe what you want to accomplish]

Follow this sequence:
1. Confirm the goal, constraints, and completion criteria. Ask only questions that change the implementation direction.
2. Give me a minimal plan, the affected scope, and the verification approach.
3. Implement in small steps while preserving existing behavior, data, and public interfaces.
4. Run relevant tests, type checks, or builds. Report only checks that actually ran.
5. Finish with the outcome, changed files, verification evidence, risks, and next step.
```

Replace the bracketed text with your task. The Agent will inspect the project and propose a plan first. Confirm the direction, then let it implement and verify.

## Four common scenarios

### 1. Implement a feature

```text
I want to add [feature] to the current project. Read the relevant code, restate the expected behavior, and give me a minimal plan. Before editing, identify the affected files, any data migration, and how you will verify the result.
```

You get a goal restatement, file impact, implementation steps, and verification commands before code changes begin.

### 2. Fix a defect

```text
The current project has this problem: [symptom].
Reproduction steps: [steps].
Reproduce it, find the root cause, make the smallest safe fix, and add a regression test. Finish with the actual test result.
```

You get reproduction evidence, a root-cause explanation, and a bounded fix instead of a surface-level patch.

### 3. Review code before merge

```text
Review the current changes for correctness, boundary conditions, error handling, security, performance, and test coverage. List findings by severity. Give a file, line, evidence, and recommendation for each finding. Do not guess without evidence.
```

You get a severity-ranked review with the locations that need attention first.

### 4. Understand an unfamiliar project

```text
Help me understand the current project. Explain the problem it solves, then trace the main flow from user request through data processing to files on disk. Identify key entry points, module boundaries, and likely failure points. Finish with a safe practice task.
```

You get a traceable main flow, a key-file list, and a low-risk exercise instead of a directory dump.

## Make the result more reliable

Add these three details to your task:

- **Goal**: the behavior change you want to see.
- **Constraints**: what must not change and what must be preserved.
- **Done means**: the test, command, or visible result that proves completion.

If you are unsure about the technical approach, say: "Give me two options, compare their scope and risk, and wait for my confirmation before implementing."

## Next: install the workflow for a project

The Prompt works immediately. To make every project session start with the same workflow and share it with your team, continue to [project-level setup (advanced)](./getting-started.md).
