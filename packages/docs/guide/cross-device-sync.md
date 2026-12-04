# 跨设备同步与新机恢复

跨设备同步的是可复用来源和锁定信息，不是 Agent 的运行时状态。把资产仓库纳入
版本控制，在新设备上用 `--frozen` 校验后重新生成目标文件。

## 1. 建立个人资产仓库

至少纳入这些文件：

- `ai.config.js`；
- `.ai/`；
- `package.json` 与对应 lockfile；
- 存在时的 `ai-jue.lock`；
- 本地 Preset 源码或明确版本引用。

排除 `node_modules/`、构建产物、缓存、会话、密钥、内部路径和 Agent 用户级状态。
MCP 凭据使用运行时环境注入，不写入资产仓库。

## 2. 推送前检查

在资产仓库中运行：

```bash
git status --short
git diff --check
npm run --if-present privacy-scan:release
npx jue apply --all --check --frozen
```

如果仓库没有隐私脚本，执行只读凭据、绝对路径和内部域名检查，并明确说明未运行
仓库隐私门禁。向用户展示变更、排除项和验证结果，得到确认后才提交或推送。

## 3. 在新设备恢复

先确认仓库和目标目录。已有克隆时，在用户确认后更新：

```bash
git pull --ff-only
```

没有克隆时，先确认目标路径，再克隆用户指定的仓库。安装依赖：

```bash
npm install
```

先做冻结检查和预览：

```bash
npx jue apply --all --check --frozen
npx jue apply --all --dry-run
```

`--frozen` 失败时停止，报告 lock 或 Capability 不一致，不自动更新 lock。

## 4. 应用到项目或用户空间

项目级：

```bash
npx jue apply --all
```

用户级：

```bash
npx jue apply --adapter claude --scope user
```

等待目标原生确认。`unconfirmed` 表示缺少原生确认路径；`failed` 必须作为失败报告。

## 5. 验证

```bash
npx jue apply --all --check
npx jue inspect --diagnostics
```

用户空间：

```bash
npx jue apply --adapter claude --scope user --check
```

最后让目标 Agent 实际读取一个生成后的 Skill 或规则，确认能被发现。
