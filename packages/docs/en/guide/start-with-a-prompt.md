# Finish a task with one prompt

Open your project in a coding Agent that can read its files. **Pick just one prompt** and replace the bracketed text before sending it. If you already have rules you want to take to another Agent, go straight to [migrating existing assets](./getting-started.md).

### Fix a reproducible bug

```text
When I [action], I get [actual result]. I expected [expected result]. Reproduce this first. Find the cause, make the smallest fix that preserves the existing interface, and use the same example to verify the before-and-after behavior.
```

For example, saving a project name with spaces keeps only its first word. Retry the original input and check that names without spaces still work. If the Agent cannot reproduce it, ask which step or test data is missing.

### Review a change before merging

```text
Review the diff for [file or change] in this project. Rank findings by impact. For each one, give the file location, the condition that triggers the problem, and a way to verify it. This is a read-only review.
```

Open the location for the highest-impact finding and check its trigger condition. If there are no findings, check which files the Agent reviewed and which checks it ran.

### Add a small feature

```text
A user needs to [action] and then see [observable result]. Find the existing entry point, make the smallest change that follows this project's conventions, and run a test for that result. Check with me before changing a public interface or migrating data.
```

For a “favorites only” search filter, try one saved result and one unsaved result with the filter both on and off.

### Understand unfamiliar code

```text
Trace how [one specific action] works in this project. Follow the actual calls from the entry point to the result, name the files and functions, and give me an existing test or a way to run this path. Explain it without editing files.
```

Open the entry point and the final implementation, then follow the test or run the action. Stop when you can locate the file where your next change would begin.

## When is it worth keeping?

For a one-off task, you are done. If you find yourself repeating the same instructions, choose the path that fits what you already have:

- Starting fresh? [Install the official workflows](./presets.md#install-base) to reuse repair and review tasks.
- Already have a rule or skill? [Preview how it transfers to another Agent](./getting-started.md).
- Want your existing project skill available in new projects too? [Apply it to user scope](./user-scope-and-reuse.md).
