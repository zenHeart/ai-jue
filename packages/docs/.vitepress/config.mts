import { defineConfig } from "vitepress";
import { withMermaid } from "vitepress-plugin-mermaid";

const zhEcosystemSidebar = [
  {
    text: "生态",
    items: [
      { text: "预设目录", link: "/ecosystem/presets" },
      { text: "插件与适配器", link: "/ecosystem/plugins" },
    ],
  },
];

const zhGuideSidebar = [
  {
    text: "找到起点",
    items: [
      { text: "一句话安装 Jue", link: "/guide/start-with-a-prompt" },
      { text: "我想复用什么？", link: "/guide/" },
      { text: "发现已有资产", link: "/guide/discover-assets" },
      { text: "把 Claude Code 技能用于 Codex", link: "/guide/getting-started" },
      { text: "为什么用 Jue", link: "/guide/what-is-ai-jue" },
    ],
  },
  {
    text: "沉淀与组合",
    items: [
      { text: "沉淀到项目", link: "/guide/migration" },
      { text: "组合本地与 npm 预设", link: "/guide/presets" },
      { text: "选择来源与覆盖顺序", link: "/guide/configuration-guide" },
      { text: "创建团队预设", link: "/guide/creating-a-preset" },
      { text: "本地验证预设", link: "/guide/local-preset-development" },
    ],
  },
  {
    text: "复用与维护",
    items: [
      { text: "验证 Agent 加载", link: "/guide/agent-quickstarts" },
      { text: "跨项目复用技能", link: "/guide/user-scope-and-reuse" },
      { text: "跨设备同步", link: "/guide/cross-device-sync" },
      { text: "更新、冲突与回退", link: "/guide/daily-workflows" },
    ],
  },
];

const zhArchitectureSidebar = [
  {
    text: "架构",
    items: [
      { text: "架构总览", link: "/architecture/" },
      { text: "架构设计原则", link: "/architecture/principles" },
      { text: "资产管理原则", link: "/architecture/asset-principles" },
      {
        text: "适配器标准化",
        link: "/architecture/adapter-standardization",
      },
      {
        text: "可扩展性与自举原则",
        link: "/architecture/extensibility",
      },
    ],
  },
  {
    text: "规范",
    items: [
      { text: "规范总览", link: "/specs/" },
      { text: "Jue MVP", link: "/specs/jue-mvp" },
      { text: "Canonical Model", link: "/specs/canonical-model" },
      { text: "Capability Source", link: "/specs/capability-source" },
      {
        text: "Codex / Claude Code Adapter",
        link: "/specs/codex-claude-code-adapters",
      },
    ],
  },
  {
    text: "Agent 支持",
    items: [
      { text: "支持画像", link: "/agents/" },
      { text: "Claude Code", link: "/agents/claude-code" },
      { text: "Codex", link: "/agents/codex" },
      { text: "Grok Build", link: "/agents/grok" },
      { text: "OpenClaw", link: "/agents/openclaw" },
      { text: "Hermes", link: "/agents/hermes" },
      { text: "Antigravity / Agy", link: "/agents/antigravity" },
    ],
  },
];

const zhReferenceSidebar = [
  {
    text: "CLI",
    items: [
      { text: "命令总览", link: "/reference/cli/" },
      { text: "核心工作流", link: "/reference/cli/workflow" },
      { text: "Capability", link: "/reference/cli/capability" },
      { text: "Preset", link: "/reference/cli/preset" },
      { text: "Extension", link: "/reference/cli/extension" },
    ],
  },
  {
    text: "配置与 API",
    items: [
      { text: "参考总览", link: "/reference/" },
      { text: "项目配置", link: "/reference/project-config" },
      { text: "Preset Manifest", link: "/reference/preset-manifest" },
      { text: "Extension API", link: "/reference/extension-api" },
      { text: "术语表", link: "/reference/glossary" },
    ],
  },
];

const zhDeveloperSidebar = [
  {
    text: "Developer",
    items: [
      { text: "总览", link: "/developer/" },
      { text: "扩展 Jue", link: "/developer/extensions" },
      { text: "脚手架与 CI", link: "/developer/integration" },
      { text: "文档事实源", link: "/developer/documentation-contract" },
      { text: "实现状态", link: "/developer/implementation-status" },
      { text: "Roadmap", link: "/developer/roadmap" },
      { text: "Delivery Plan", link: "/developer/delivery-plan" },
      { text: "Claude Code 执行手册", link: "/developer/claude-code-execution" },
    ],
  },
  {
    text: "RFCs",
    items: [
      { text: "RFC 清单", link: "/developer/rfcs/" },
      {
        text: "RFC-0001 最小转换模型",
        link: "/developer/rfcs/0001-minimal-conversion-model",
      },
      {
        text: "RFC-0002 Plugin / Bundle Artifact 的 apply 合同",
        link: "/developer/rfcs/0002-plugin-artifact-apply",
      },
      {
        text: "RFC-0003 apply 作用域与目标根",
        link: "/developer/rfcs/0003-apply-scope-target-root",
      },
      {
        text: "RFC-0004 项目层链接 inspect 合同",
        link: "/developer/rfcs/0004-inspect-link-pattern",
      },
      {
        text: "RFC-0005 directoryPerItem 孤儿删除",
        link: "/developer/rfcs/0005-directory-per-item-prune",
      },
      {
        text: "RFC-0006 同一运行时 Skill 碰撞",
        link: "/developer/rfcs/0006-skill-same-runtime-collision",
      },
      {
        text: "RFC-0007 Hermes Cron Capability",
        link: "/developer/rfcs/0007-hermes-cron-capability",
      },
      {
        text: "RFC-0008 Extension-owned Capability Registry",
        link: "/developer/rfcs/0008-extension-owned-capability-registry",
      },
      {
        text: "RFC-0009 Adapter Read 合同",
        link: "/developer/rfcs/0009-adapter-read-contract",
      },
      {
        text: "RFC-0010 共享资产与运行时分离（实施中）",
        link: "/developer/rfcs/0010-shared-assets-and-runtime",
      },
      {
        text: "RFC-0016 技能改名后如何处理旧副本 (Proposed)",
        link: "/developer/rfcs/0016-managed-skill-retirement",
      },
    ],
  },
];

const enEcosystemSidebar = [
  {
    text: "Ecosystem",
    items: [
      { text: "Presets", link: "/en/ecosystem/presets" },
      { text: "Plugins and adapters", link: "/en/ecosystem/plugins" },
    ],
  },
];

const enGuideSidebar = [
  {
    text: "Get started",
    items: [
      { text: "Set up with one prompt", link: "/en/guide/start-with-a-prompt" },
      { text: "What can I reuse?", link: "/en/guide/" },
      { text: "Find existing assets", link: "/en/guide/discover-assets" },
      { text: "Use a Claude Code skill in Codex", link: "/en/guide/getting-started" },
      { text: "Why Jue", link: "/en/guide/what-is-ai-jue" },
    ],
  },
  {
    text: "Capture and compose",
    items: [
      { text: "Capture project assets", link: "/en/guide/migration" },
      { text: "Combine local and npm presets", link: "/en/guide/presets" },
      { text: "Sources and precedence", link: "/en/guide/configuration-guide" },
      { text: "Create a team preset", link: "/en/guide/creating-a-preset" },
      { text: "Test a local preset", link: "/en/guide/local-preset-development" },
    ],
  },
  {
    text: "Reuse and maintain",
    items: [
      { text: "Verify native discovery", link: "/en/guide/agent-quickstarts" },
      { text: "Reuse across projects", link: "/en/guide/user-scope-and-reuse" },
      { text: "Sync across devices", link: "/en/guide/cross-device-sync" },
      { text: "Updates, conflicts and rollback", link: "/en/guide/daily-workflows" },
    ],
  },
];

const enArchitectureSidebar = [
  {
    text: "Architecture",
    items: [
      { text: "Overview", link: "/en/architecture/" },
      { text: "Architecture principles", link: "/en/architecture/principles" },
      { text: "Asset Management Principles", link: "/en/architecture/asset-principles" },
      {
        text: "Adapter Standardization",
        link: "/en/architecture/adapter-standardization",
      },
      {
        text: "Extensibility and Self-Hosting",
        link: "/en/architecture/extensibility",
      },
    ],
  },
  {
    text: "Specifications",
    items: [
      { text: "Specification Index", link: "/en/specs/" },
      { text: "Jue MVP", link: "/en/specs/jue-mvp" },
      { text: "Canonical Model", link: "/en/specs/canonical-model" },
      { text: "Capability Source", link: "/en/specs/capability-source" },
      {
        text: "Codex / Claude Code Adapter",
        link: "/en/specs/codex-claude-code-adapters",
      },
    ],
  },
  {
    text: "Agent Support",
    items: [
      { text: "Support Profiles", link: "/en/agents/" },
      { text: "Claude Code", link: "/en/agents/claude-code" },
      { text: "Codex", link: "/en/agents/codex" },
      { text: "Grok Build", link: "/en/agents/grok" },
      { text: "OpenClaw", link: "/en/agents/openclaw" },
      { text: "Hermes", link: "/en/agents/hermes" },
      { text: "Antigravity / Agy", link: "/en/agents/antigravity" },
    ],
  },
];

const enReferenceSidebar = [
  {
    text: "CLI",
    items: [
      { text: "Command Overview", link: "/en/reference/cli/" },
      { text: "Core Workflow", link: "/en/reference/cli/workflow" },
      { text: "Capability", link: "/en/reference/cli/capability" },
      { text: "Preset", link: "/en/reference/cli/preset" },
      { text: "Extension", link: "/en/reference/cli/extension" },
    ],
  },
  {
    text: "Configuration and API",
    items: [
      { text: "Overview", link: "/en/reference/" },
      {
        text: "Project Configuration",
        link: "/en/reference/project-config",
      },
      { text: "Preset Manifest", link: "/en/reference/preset-manifest" },
      { text: "Extension API", link: "/en/reference/extension-api" },
      { text: "Glossary", link: "/en/reference/glossary" },
    ],
  },
];

const enDeveloperSidebar = [
  {
    text: "Developer",
    items: [
      { text: "Overview", link: "/en/developer/" },
      { text: "Extend Jue", link: "/en/developer/extensions" },
      { text: "Scaffolding and CI", link: "/en/developer/integration" },
      {
        text: "Documentation Contract",
        link: "/en/developer/documentation-contract",
      },
      {
        text: "Implementation Status",
        link: "/en/developer/implementation-status",
      },
      { text: "Roadmap", link: "/en/developer/roadmap" },
      { text: "Delivery Plan", link: "/en/developer/delivery-plan" },
      { text: "Claude Code Runbook", link: "/en/developer/claude-code-execution" },
    ],
  },
  {
    text: "RFCs",
    items: [
      { text: "RFC Index", link: "/en/developer/rfcs/" },
      {
        text: "RFC-0001 Minimal Conversion Model",
        link: "/en/developer/rfcs/0001-minimal-conversion-model",
      },
      {
        text: "RFC-0002 Plugin Artifact apply",
        link: "/en/developer/rfcs/0002-plugin-artifact-apply",
      },
      {
        text: "RFC-0003 Apply Scope and Target Root",
        link: "/en/developer/rfcs/0003-apply-scope-target-root",
      },
      {
        text: "RFC-0004 Inspect link-pattern contract",
        link: "/en/developer/rfcs/0004-inspect-link-pattern",
      },
      {
        text: "RFC-0005 directoryPerItem orphan removal",
        link: "/en/developer/rfcs/0005-directory-per-item-prune",
      },
      {
        text: "RFC-0006 Same-runtime Skill collision",
        link: "/en/developer/rfcs/0006-skill-same-runtime-collision",
      },
      {
        text: "RFC-0007 Hermes Cron Capability",
        link: "/en/developer/rfcs/0007-hermes-cron-capability",
      },
      {
        text: "RFC-0008 Extension-owned Capability Registry",
        link: "/en/developer/rfcs/0008-extension-owned-capability-registry",
      },
      {
        text: "RFC-0009 Adapter Read contract",
        link: "/en/developer/rfcs/0009-adapter-read-contract",
      },
      {
        text: "RFC-0010 Shared assets and runtime state (implementing)",
        link: "/en/developer/rfcs/0010-shared-assets-and-runtime",
      },
      {
        text: "RFC-0016 Handling the old copy after a skill rename (Proposed)",
        link: "/en/developer/rfcs/0016-managed-skill-retirement",
      },
    ],
  },
];

// https://vitepress.dev/reference/site-config
export default withMermaid(
  defineConfig({
    title: "Jue",
    titleTemplate: ":title · Jue",
    description: "Find and capture existing assets, combine local and npm presets, and reuse skills, rules and MCP settings across Agents.",
    lang: "zh-CN",
    sitemap: {
      hostname: "https://jue.zenheart.site",
    },
    head: [
      ["link", { rel: "icon", href: "data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22><rect width=%2264%22 height=%2264%22 rx=%2212%22 fill=%22%23111411%22/><path d=%22M16 16h12v6h-6v6h-6V16zm20 0h12v12h-6v-6h-6v-6zM16 36h6v6h6v6H16V36zm26 0h6v12H36v-6h6v-6z%22 fill=%22%23c0db42%22/></svg>" }],
      ["meta", { property: "og:type", content: "website" }],
      ["meta", { property: "og:site_name", content: "Jue" }],
      ["meta", { property: "og:title", content: "Jue — Define once. Adapt everywhere." }],
      ["meta", { property: "og:description", content: "Find and capture existing assets, combine local and npm presets, and reuse skills, rules and MCP settings across Agents." }],
      ["meta", { property: "og:image", content: "https://jue.zenheart.site/og.png" }],
      ["meta", { name: "twitter:card", content: "summary_large_image" }],
      ["meta", { name: "twitter:image", content: "https://jue.zenheart.site/og.png" }],
    ],
    locales: {
      root: {
        label: "简体中文",
        lang: "zh",
        description: "发现并沉淀已有资产，组合本地与 npm 预设，跨 Agent 复用技能、规则和 MCP 配置。",
        themeConfig: {
          nav: [
            { text: "首页", link: "/" },
            { text: "指南", link: "/guide/" },
            { text: "生态", link: "/ecosystem/presets" },
            { text: "架构", link: "/architecture/" },
            { text: "参考", link: "/reference/" },
            { text: "版本", link: "/releases/" },
            { text: "开发者", link: "/developer/" },
          ],
          sidebar: {
            "/guide/": zhGuideSidebar,
            "/ecosystem/": zhEcosystemSidebar,
            "/architecture/": zhArchitectureSidebar,
            "/specs/": zhArchitectureSidebar,
            "/agents/": zhArchitectureSidebar,
            "/reference/": zhReferenceSidebar,
            "/developer/": zhDeveloperSidebar,
          },
        },
      },
      en: {
        label: "English",
        lang: "en",
        description: "Find and capture existing assets, combine local and npm presets, and reuse skills, rules and MCP settings across Agents.",
        link: "/en/",
        themeConfig: {
          nav: [
            { text: "Home", link: "/en/" },
            { text: "Guide", link: "/en/guide/" },
            { text: "Ecosystem", link: "/en/ecosystem/presets" },
            { text: "Architecture", link: "/en/architecture/" },
            { text: "Reference", link: "/en/reference/" },
            { text: "Releases", link: "/en/releases/" },
            { text: "Developer", link: "/en/developer/" },
          ],
          sidebar: {
            "/en/guide/": enGuideSidebar,
            "/en/ecosystem/": enEcosystemSidebar,
            "/en/architecture/": enArchitectureSidebar,
            "/en/specs/": enArchitectureSidebar,
            "/en/agents/": enArchitectureSidebar,
            "/en/reference/": enReferenceSidebar,
            "/en/developer/": enDeveloperSidebar,
          },
        },
      },
    },
    themeConfig: {
      logo: {
        src: "data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 40 40%22><rect width=%2240%22 height=%2240%22 rx=%229%22 fill=%22%23111411%22/><path d=%22M9 9h9v4h-5v5H9V9zm13 0h9v9h-4v-5h-5V9zM9 22h4v5h5v4H9v-9zm18 0h4v9h-9v-4h5v-5z%22 fill=%22%23c0db42%22/></svg>",
        alt: "Jue",
      },
      search: {
        provider: "local",
      },
      socialLinks: [
        { icon: "github", link: "https://github.com/zenHeart/ai-jue" },
      ],
      footer: {
        message: "Define once. Adapt everywhere.",
        copyright: "Released under the MIT License.",
      },
    },
    vite: {
      // Mermaid imports both CommonJS entry points when rendering diagrams in the dev server.
      optimizeDeps: { include: ["fastdom", "fastdom/extensions/fastdom-promised.js"] },
    },
    mermaid: {
      // 参考 https://mermaid.js.org/config/getting-started.html#mermaidapi-configuration-defaults
      // scale: 1, // 控制图表缩放，可以调整以适应页面
      // 其他任何 Mermaid 配置
    },
  }),
);
