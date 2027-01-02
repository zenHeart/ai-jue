# RFC-0020 · 多个目标共用文件时，怎样保留已经正确的内容

> **Proposed** · 2026-12-22 · [关联议题](https://github.com/zenHeart/ai-jue/issues/44)

## 需要决定什么

团队在一个项目中同时使用两个 Agent。它们共用一份交接说明，甲已经满意，乙想修改它。建议联合预览直接告诉用户哪些目标要求不同、受影响的相对路径，并保留当前文件。先统一要求或选择独立工作区，再执行写入。

## 背景与复现

在空项目安装 `ai-jue@3.1.14`。将下列文件存为 `provider/index.cjs`，在同目录放置 `package.json`。用临时用户目录测试，保留原工作区。

```js
const { defineExtension, managedMarkdownFile, CANONICAL_CAPABILITY_TYPES } = require("ai-jue-core")
const file = managedMarkdownFile({ filePath: root => require("node:path").join(root, "shared.md") })
const adapter = (id, text) => ({
  id,
  metadata: { defaultArtifact: "project", artifacts: [{ id: "project" }] },
  capabilities: Object.fromEntries(CANONICAL_CAPABILITY_TYPES.map(key => [key, "supported"])),
  read: async () => ({}),
  write: async (_, { artifactRoot }) => file.write(artifactRoot, text, id),
  confirm: async () => ({ target: id, status: "unconfirmed" })
})
exports.default = defineExtension({ adapters: [adapter("team-a", "a"), adapter("team-b", "b")] })
```

**`provider/package.json`**

```json
{"name":"team-provider","version":"1.0.0","main":"index.cjs","peerDependencies":{"ai-jue-core":"^3.0.0"}}
```

**`jue.config.js`**

```js
module.exports = { extensions: ["./provider"] }
```

```bash
npx jue apply --adapter team-a
npx jue apply --adapter team-a --adapter team-b --dry-run
npx jue apply --adapter team-a --adapter team-b --check
npx jue apply --adapter team-a --adapter team-b
npx jue apply --adapter team-a --adapter team-b
npx jue apply --adapter team-a --adapter team-b --check
```

六次退出码依次为 `0 0 3 0 0 3`。第四、五步让 `shared.md` 的管理区从 `a` 变成 `b`，再变回 `a`。将第二个 Adapter 的正文也改为 `a`，在另一空项目重试，六次均为 0，正文稳定。

映射工厂在目标已满足要求时返回空数组。此时宿主只看到另一端的变更。[项目指令修复](https://github.com/zenHeart/ai-jue/pull/111)可利用已有的 `readsProjectInstructions` 识别共用根指令。普通路径还缺少这样的证据。

## 建议合同

1. 在现有 `write` 调用内，允许 Adapter 把仍需保持原样的相对文件路径交给宿主。建议由共享映射工厂在比较内容时提供，手写映射可用同一入口。宿主从当前调用绑定 Adapter、目标根和作用域，并按现有路径约束与实际内容计算摘要。限定本次操作，沿用 [Artifact](../../architecture/index.md) 比较和执行机制。
2. 首期仅覆盖共享整文件、同一 Markdown 管理区。宿主合并相同要求并保留两端的检查结果。另一端想改变或删除已要求保留的内容时，在写入目标、锁文件和本机记录前停止。只显示两端名称和相对路径。预览、检查和写入一致返回 1。未解决前保持现状。
3. 执行前重新检查内容。执行期间发生变化时，沿用现有漂移与回滚处理。保留声明不授予任何修改、删除或接管权限。个人来源的授权继续遵照 [RFC-0010](0010-shared-assets-and-runtime.md)。
4. 老版本扩展仍可使用现有变更数组。缺少保留声明时，报告核验范围。共享 JSON 文件中两个互不相关的字段需要分别比较，整文件要求容易误拦，留待独立审议。

## 取舍与验收

- 空变更可能表示目标已满足要求，也可能表示与该文件无关。若为每个路径增加专属元数据，新 Adapter 和动态目录都需要重复定义。若在副本中预写再调用所有扩展，成本随目录规模增加，而且扩展将被重复执行。
- 先验证上述双目标，再交换顺序、增加第三个无关目标，覆盖首次应用、已满足其中一端、双方一致、双方无关、删除、人工编辑、越界、不同作用域和旧版扩展混用。冲突时比较所有目标、锁与本机状态，确认字节不变。兼容时检查只写一次、重复应用无变化、两端分别确认。
- 回退时恢复匹配的 CLI、核心包、扩展版本及配置，在独立工作区核对原件。旧版仍存在上述交替写入现象。

**待审**　是否先允许在现有写入上下文中声明原样保留的文件？旧扩展缺少证据时，是提示核验范围，还是要求用户隔离后才能联合应用？
