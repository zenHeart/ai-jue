# Roadmap

## 3.0

Follow the [eight principles](../architecture/principles.md) and [RFC-0010](./rfcs/0010-shared-assets-and-runtime.md). Start with an existing skill and finish with a new session reading an attachment on another device. See [implementation status](implementation-status.md) for code and tests.

| Stage | Acceptance |
| --- | --- |
| Discover and save | Show project and user assets with scope and origin. Capture selected attachments and report name conflicts |
| Compose and adapt | Keep originals in place. Refresh presets with local adjustments. Rebuild a clean checkout with Git and npm |
| Personal sync | Limit sharing to authorized content. Retry independent conflicts, recover after interruption and retain local copies after remote removal |
| Install and bootstrap | Follow the homepage prompt on a clean system. Reuse the same jue skill across directories. Generate repository instructions from its own preset |
| Release | Separate candidate archives from registry packages. Follow the [delivery plan](delivery-plan.md) for tutorials, three native schedulers, invocation and cleanup |

Other package managers must pass the same clean installation, integrity and drift checks as npm before joining the frozen installation matrix.
