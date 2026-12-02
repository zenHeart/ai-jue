# ADR-0005：测试默认禁止真实 Adapter 安装

> 状态：Accepted
> 日期：2026-12-02

## 背景

Apply 测试在 Adapter 尚未构建或无法解析时会调用生产 auto-install 路径，真实执行 npm/pnpm/yarn。基线测试曾因此改写根 `package.json` 与 lockfile，使测试结果依赖宿主环境和执行顺序。

## 决策

- Vitest 默认设置 `AI_JUE_DISABLE_AUTO_INSTALL=1`。
- Apply 在未注入 installer 且该环境变量开启时拒绝真实安装。
- 需要验证 auto-install 的测试必须显式注入 `spawnSync` mock。
- 非安装用例统一注入 `noRealInstallRuntime`，误入安装路径时立即失败。
- guard 自测使用假 npm 和 marker，即使 guard 失效也不会触碰真实包管理器。
- 测试必须恢复 `PATH`、环境变量、cwd 和 `process.exitCode`。

## 结果

测试不再依赖真实网络或包管理器，不会改写仓库依赖文件。生产默认行为保持不变。
