# ai-jue

> The AI coding capability management framework.

Part of the [ai-jue](https://github.com/zenHeart/ai-jue) monorepo.

## Installation

```bash
npm install ai-jue
```

## Sync personal skills

Install the CLI with `npm install -g ai-jue`. Connect a trusted private asset repository once per device.

```sh
jue init --sync-repo https://github.com/OWNER/ASSETS.git --adapter claude
jue apply --sync --dry-run
```

Review the requested commit before loading repository configuration. Replace `COMMIT` with its full ID.

```sh
jue apply --sync --trust-revision COMMIT --dry-run
jue apply --sync --trust-revision COMMIT
jue apply --sync
```

See the [sync guide](https://github.com/zenHeart/ai-jue/blob/main/packages/docs/en/guide/cross-device-sync.md) for creating a repository, choosing skills, enabling background receive and resolving conflicts.

## License

MIT
