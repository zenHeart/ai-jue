# ADR-0019：RFC 文档合同从目录动态派生

> 状态：Accepted
> 日期：2026-12-02

## 背景

文档合同测试硬编码 RFC-0001–0006，已导航的 RFC-0007/0008 无法自动进入 locale pairing、索引和侧栏门禁。

## 决策

- 从中英文 RFC 目录动态派生文件清单，并要求目录对称、命名规范。
- 索引链接按 locale 基址解析，精确匹配目录文件。
- VitePress 侧栏从默认 `defineConfig` 的 `locales.root/en.themeConfig.sidebar` AST 提取并精确比较。
- Markdown 代码块按围栏字符与长度剥离，目录与索引检查不受代码示例干扰。

## 结果

新增 RFC 时，缺失翻译、索引行或任一侧栏入口都会自动失败，无需维护第二份 RFC 清单。
