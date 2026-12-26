import i18next from "i18next";

const resources = {
  en: {
    translation: {
      common: {
        invalid_mcp: "Use a servers map for MCP connections. Check the service names in the source.",
        invalid_preset: "Use an object for ai and an array of nonempty names for ai.presets.",
        invalid_selector: "Provide one nonempty value for --{{option}}.",
        invalid_source: "Provide one source name, for example --from claude.",
        invalid_config_file: "Found {{file}}. Review the settings and export the object from jue.config.js using module.exports or export default.",
        empty_source: "No project assets found for {{source}}. Run jue inspect --assets at the project root and check the source files.",
        error: "Error: {{message}}",
        warning: "Warning: {{message}}",
        success: "Success: {{message}}",
        verbose_describe: "Run with verbose logging",
        demand_command: "You need at least one command before moving on",
      },
      commands: {
        apply: {
          describe: "Apply AI configurations based on jue.config.js",
          watch_describe: "Watch for changes and re-apply automatically",
          adapter_describe:
            "Specify adapters to run (repeatable or comma-separated), e.g. --adapter codex --adapter claude",
          all_describe: "Run all discovered adapters (-a)",
          from_describe: "Read Canonical assets directly from this source Adapter",
          preserved_changed: "{{adapter}} needs the unchanged file {{file}}. Review changes and preview again.",
          output_conflict: "Review ownership at {{dir}}. Include the original source and all recorded consumers ({{users}}). Compare local edits before retrying.",
          output_retired: "Retired {{dir}}. Recorded consumer: {{users}}.",
          output_retained: "Kept {{dir}}. Recorded consumers: {{users}}.",
          preserved_unknown: "{{adapter}} reported no preserved paths. Check shared outputs separately.",
          move_preview: "{{action}} {{adapter}} ({{scope}}) {{dir}}. Source {{source}}. Local backup {{backup}}. Verify all users before confirming.",
          move_blocked: "Cannot move {{dir}}. Check the source, exclusive ownership, local files, backup and pending updates.",
          detach_preview: "Unregister {{user}} from {{dir}} ({{scope}}). Keep {{users}}. Files remain discoverable.",
          detach_blocked: "Verify the shared asset, source and remaining Adapter. Apply the unchanged source with all original consumers before detaching.",
          move_done: "Verified {{action}} for {{dir}}.",
          move_confirm: "Preview again with --dry-run and confirm the exact plan with --confirm-plan.",
          retained: "{{adapter}} ({{scope}}) kept {{dir}} ({{status}}). Previously written from this source, absent from this selection. Review all users before moving it.",
          unchanged: "unchanged",
          modified: "modified locally",
          unverified: "unable to verify files",
          unknown_provider: "unverified provider",
          source_conflict: "Source conflict at {{dir}}. Previous {{previous}}, current {{current}}. Verify the package and location. Rebuild in a separate project and compare before switching.",
          source_not_declared: "Source Adapter {{source}} was not found in extensions. Check its ID and declare the trusted source package.",
          from_frozen_error: "--frozen cannot be combined with --from; frozen applies to resolved Capability Sources.",
          config_describe: "Path to jue.config.js or an asset repository directory",
          skip_unsupported_describe: "Skip Capability subsets that a target declares unsupported",
          running: "\n🚀 Running apply command...",
          no_config_detected:
            "No project input found. Check jue.config.js, .agents/ or AGENTS.md in the source directory, or run jue init.",
          ask_init_before_apply:
            "Run interactive initialization now? (Y/n)",
          no_config_non_interactive:
            "Non-interactive mode cannot run initialization. Please run `jue init` first or create jue.config.js.",
          read_only_requires_config:
            "Dry-run and check are read-only. Run `jue init` explicitly before previewing or checking.",
          read_only_missing_adapter:
            "Read-only apply will not install missing Adapter {{packageName}}. Install it explicitly first.",
          init_declined:
            "Initialization skipped. Apply is not executed.",
          init_not_completed:
            "Initialization did not produce a valid config. Apply is not executed.",
          init_completed_continue:
            "Initialization completed. Continuing apply...",
          finding_adapters: "Finding adapters...",
          no_adapters: "No adapters found. No files will be generated.",
          no_adapter_detected:
            "No adapter footprint detected in current project.",
          no_adapter_selected:
            "No adapters selected. Use --adapter to choose adapters, or --all/-a to run all.",
          auto_detected_adapters:
            "No explicit adapter selected. Auto-detected {{count}} adapter(s): {{names}}",
          configured_adapters:
            "No explicit adapter selected. Using {{count}} configured target(s): {{names}}",
          user_scope_requires_selection:
            "User scope requires --adapter, --all, or an enabled targets entry; project footprints are not used as user authorization.",
          manual_selected_adapters:
            "Manually selected {{count}} adapter(s): {{names}}",
          manual_selection_intro:
            "No local tool footprint found. Please select adapters to run:",
          manual_selection_hint:
            "Multiple selection supported. Enter numbers or adapter names separated by commas/spaces (for example: 1,3 or codex claude). Enter \"all\" to select all.",
          manual_selection_hint_inquirer:
            "Use ↑/↓ to navigate, <space> to select, <enter> to confirm.",
          manual_selection_prompt: "Adapter selection>",
          manual_selection_unavailable:
            "Interactive adapter selection is unavailable in non-interactive mode.",
          found_adapters: "Found {{count}} adapter(s): {{names}}",
          unknown_adapters:
            "Unknown adapter(s): {{unknown}}. Available adapters: {{available}}",
          installing_adapter:
            "Installing adapter {{packageName}} via: {{command}}",
          installed_adapter:
            "Installed adapter package: {{packageName}}",
          install_adapter_failed:
            "Failed to install adapter {{packageName}}. Please install it manually and rerun apply.",
          auto_install_blocked:
            "The installation policy does not allow automatic installation of {{packageName}}; install it manually via: {{command}}",
          untrusted_extension:
            "Skipping extension {{packageName}}: not listed in `extensions` allowlist.",
          running_adapter: "Running adapter: {{name}}",
          adapter_failed: "Error running adapter {{name}}: {{message}}",
          batch_rolled_back:
            "Multi-target apply was not committed because at least one target failed during preparation.",
          dry_run_describe:
            "Preview Artifact changes without mutating config, lock, or Artifact roots",
          check_describe:
            "Read-only: exit non-zero if changes, drift, or unauthorized actions would be needed",
          artifact_describe:
            "Artifact shape: project|workspace|plugin|compatible-bundle|skill-plugin. Defaults keep today's project/workspace apply. OpenClaw plugin means a Claude/Codex-compatible bundle; Hermes plugin means skill-plugin.",
          scope_describe:
            "Apply boundary: project or user. CLI overrides targets.<adapter>.scope; default is project.",
          core: {
            shared_conflict: "Conflicting Adapter output at {{file}} ({{first}}, {{second}}). Align shared content or use separate workspaces.",
            planned: "{{name}}: {{count}} change(s) would be written:",
            applied: "{{name}}: applied {{count}} change(s):",
            conflict:
              "{{name}}: blocked — on-disk state no longer matches what was last applied:",
            unauthorized:
              "{{name}}: blocked — the following change(s) require authorization:",
            no_change: "{{name}}: already up to date, no changes needed",
            rolled_back:
              "{{name}}: apply failed partway and was rolled back: {{message}}",
            confirmed: "{{name}}: target confirmed through the Adapter's native path",
            unconfirmed:
              "{{name}}: target-native confirmation is unavailable",
            confirm_failed: "{{name}}: target-native confirmation failed",
            capability_degraded:
              "target={{target}} capability={{capability}} level={{level}} ({{count}} item(s) will be degraded or partially converted)",
            capability_unsupported:
              "target={{target}} capability={{capability}} level={{level}} ({{count}} item(s) are unsupported by this target; apply is blocked)",
            capability_unsupported_skipped:
              "target={{target}} capability={{capability}} level={{level}} ({{count}} item(s) skipped for this target)",
            capability_unsupported_error:
              "target={{target}} cannot apply unsupported capabilities: {{capabilities}}",
            extension_check_unverified:
              "target={{target}} cannot verify requested Extension capabilities by readback: {{capabilities}}",
            extension_check_read_failed:
              "target={{target}} could not read back requested Extension capabilities: {{capabilities}}",
          },
          loaded_config: "Loaded user config.",
          finished: "✨ Apply command finished.",
          failed: "Failed to apply configuration: {{message}}",
          watch_start:
            "\n[WATCH] Watching config files (jue), AGENTS.md, and asset directories (.agents)...",
          watch_update: "\n[UPDATE] File change detected. Re-applying...",
          watch_stop: "\nStopping watch mode...",
        },
        init: {
          describe: "Initialize AI configuration in your project",
          running: "Initializing ai-jue...",
          from_describe: "Extract existing native assets from this Adapter",
          adapter_describe: "Target Adapter to configure (repeatable)",
          dry_run_describe: "Preview extracted assets without writing files",
          yes_describe: "Accept defaults without interactive prompts",
          multiple_sources: "Multiple source Adapters were detected ({{names}}). Pass --from to choose one.",
          select_source: "Multiple source Adapters were detected:\n{{names}}",
          source_selection_prompt: "Source Adapter number: ",
          invalid_source_selection: "Invalid source Adapter selection.",
          extracting: "Extracting Canonical assets from {{source}}...",
          extract_preview: "Canonical write preview: {{count}} file(s).",
          extracted: "Captured {{count}} project file(s).",
          unchanged: "All source files already match the project ({{count}}).",
          extract_conflicts: "Canonical write conflicts: {{paths}}",
          config_preview: "jue.config.js preview generated; no files were written.",
          skip_install_auto: "Preset {{packageName}} is not installed; non-interactive init skipped installation.",
          already_exists: "jue.config.js already exists.",
          ask_create_config: "Create jue.config.js? (Y/n) ",
          ask_preset: "Enter preset name (default: base): ",
          created_config: "Created jue.config.js",
          ask_create_dir: "Create .agents directory structure? (y/N) ",
          created_dir:
            "Created .agents directory.",
          skip_create_dir:
            "Skipped creating .agents directory. You can add it later when needed.",
          skip_create_dir_auto:
            "Skipped .agents scaffold in guided apply flow (progressive enhancement only).",
          ask_install_preset:
            "Preset package {{packageName}} is not installed. Install now? (Y/n) ",
          installing_preset:
            "Installing preset {{packageName}} via: {{command}}",
          installed_preset:
            "Installed preset package: {{packageName}}",
          install_preset_failed:
            "Failed to install preset package {{packageName}}. Please install it manually and rerun apply.",
          skip_install_preset:
            "Skipped installing preset package {{packageName}}. Apply may not load preset assets.",
          preset_already_installed:
            "Preset package already installed: {{packageName}}",
          dir_exists: ".agents directory already exists.",
        },
        inspect: {
          describe: "Read-only inspection of Presets, Capabilities, Adapters, and Artifacts",
          extension_describe: "Path or npm package name of the Extension to inspect",
          config_describe: "Path to jue.config.js or an asset repository directory",
          diagnostics_describe:
            "Report project Skill link patterns; with --extension also report Adapter capabilities and apply-readiness",
          no_target: "Specify --diagnostics or --extension <path> (--capability/--preset/--target are not implemented yet).",
          invalid_extension: "❌ Extension package metadata is invalid:",
          adapter_line: "Adapter: {{id}}",
          apply_readiness:
            "Apply readiness for {{id}}: {{status}} (pending: {{pending}}, conflicts: {{conflicts}}, unauthorized: {{unauthorized}})",
          link_pattern_header: "Link pattern findings ({{count}}):",
          link_pattern_none: "No project-layer skill link patterns found.",
          link_pattern_finding: "[{{severity}}] {{code}}: {{path}}",
          link_pattern_remediation: "  {{remediation}}",
          failed: "Failed to inspect: {{message}}",
        },
      },
    },
  },
  zh: {
    translation: {
      common: {
        error: "错误: {{message}}",
        warning: "警告: {{message}}",
        success: "成功: {{message}}",
        invalid_mcp: "请将 MCP 连接放在 servers 对象中，核对来源中的服务名。",
        invalid_preset: "请将 ai 写成对象，ai.presets 写成由非空名称组成的数组。",
        invalid_selector: "请为 --{{option}} 指定一个非空值。",
        invalid_source: "请指定一个来源，例如 --from claude。",
        invalid_config_file: "发现 {{file}}。请核对设置，在 jue.config.js 中用 module.exports 或 export default 导出配置对象。",
        empty_source: "未找到 {{source}} 可读取的项目资产。请在项目根目录运行 jue inspect --assets 并核对来源文件。",
      },
      commands: {
        apply: {
          describe: "基于 jue.config.js 应用 AI 配置",
          watch_describe: "监听文件变化并自动重新应用",
          adapter_describe:
            "指定要执行的适配器（可重复或逗号分隔），例如 --adapter codex --adapter claude",
          all_describe: "执行全部已发现的适配器（-a）",
          from_describe: "直接从指定来源 Adapter 读取 Canonical 资产",
          preserved_changed: "{{adapter}} 需要保留的文件 {{file}} 已变化，请核对后重新预览。",
          output_conflict: "请核对 {{dir}} 的归属和本地修改，使用原来源并选中所有已记录的使用者（{{users}}）。",
          output_retired: "已退役 {{dir}}。记录的使用者为 {{users}}。",
          output_retained: "已保留 {{dir}}。记录的使用者为 {{users}}。",
          preserved_unknown: "{{adapter}} 未报告需保留的路径，请另行核对共享输出。",
          move_preview: "{{action}} {{adapter}}（{{scope}}）{{dir}}。来源 {{source}}，本机备份 {{backup}}。确认前请核对所有使用者。",
          move_blocked: "无法移动 {{dir}}。请核对来源、独占归属、本地文件、备份及待应用的更新。",
          detach_preview: "解除 {{user}} 对 {{dir}}（{{scope}}）的登记。保留 {{users}}，客户端仍可发现文件。",
          detach_blocked: "核对共享资产、来源和保留的 Adapter。请先用所有原使用者共同应用未修改的来源。",
          move_done: "{{action}} 已核验 {{dir}}。",
          move_confirm: "请用 --dry-run 重新预览，再用 --confirm-plan 确认该计划。",
          retained: "{{adapter}}（{{scope}}）保留了 {{dir}}（{{status}}）。此来源曾写入该目录，本次未选中。移动前请核对所有使用者。",
          unchanged: "文件未改动",
          modified: "本地有修改",
          unverified: "无法核验文件",
          unknown_provider: "提供方未核实",
          source_conflict: "{{dir}} 来源冲突。原提供方 {{previous}}，当前提供方 {{current}}。请核对包名和位置，在独立项目中重建并比较后再切换。",
          source_not_declared: "在 extensions 中找不到来源 Adapter {{source}}。请核对 ID 并声明可信来源包。",
          from_frozen_error: "--frozen 不能与 --from 同时使用；--frozen 用于已解析的 Capability Source。",
          config_describe: "jue.config.js 文件或资产仓库目录路径",
          skip_unsupported_describe: "跳过目标声明不支持的能力子集",
          running: "\n🚀 正在运行 apply 命令...",
          no_config_detected:
            "未找到项目来源。请检查来源目录中的 jue.config.js、.agents/ 或 AGENTS.md，或运行 jue init。",
          ask_init_before_apply:
            "是否现在执行交互式初始化？(Y/n)",
          no_config_non_interactive:
            "当前为非交互模式，无法自动初始化。请先执行 `jue init` 或创建 jue.config.js。",
          read_only_requires_config:
            "dry-run 与 check 为只读模式。请先显式执行 `jue init`，再运行预览或检查。",
          read_only_missing_adapter:
            "只读 apply 不会安装缺失的 Adapter {{packageName}}。请先显式安装。",
          init_declined:
            "已跳过初始化，本次不会执行 apply。",
          init_not_completed:
            "初始化后仍未生成有效配置，本次不会执行 apply。",
          init_completed_continue:
            "初始化完成，继续执行 apply...",
          finding_adapters: "正在查找适配器...",
          no_adapters: "未找到适配器。将不会生成任何文件。",
          no_adapter_detected:
            "当前项目未检测到适配器环境痕迹。",
          no_adapter_selected:
            "未选择适配器。请使用 --adapter 指定，或使用 --all/-a 执行全部。",
          auto_detected_adapters:
            "未显式指定适配器，已自动识别 {{count}} 个适配器: {{names}}",
          configured_adapters:
            "未显式指定适配器，使用配置中的 {{count}} 个 target：{{names}}",
          user_scope_requires_selection:
            "用户级作用域必须通过 --adapter、--all 或启用的 targets 条目明确选择；项目痕迹不视为用户目录授权。",
          manual_selected_adapters:
            "已手动选择 {{count}} 个适配器: {{names}}",
          manual_selection_intro:
            "未发现本地工具环境痕迹，请手动选择要执行的适配器：",
          manual_selection_hint:
            "支持多选。请输入编号或适配器名称，多个可用逗号或空格分隔（例如：1,3 或 codex claude）。输入 all 表示全部。",
          manual_selection_hint_inquirer:
            "使用 ↑/↓ 移动，空格选择，回车确认。",
          manual_selection_prompt: "适配器选择>",
          manual_selection_unavailable:
            "当前为非交互模式，无法手动选择适配器。",
          found_adapters: "找到 {{count}} 个适配器: {{names}}",
          unknown_adapters:
            "存在未知适配器: {{unknown}}。可用适配器: {{available}}",
          installing_adapter:
            "正在安装适配器 {{packageName}}，命令: {{command}}",
          installed_adapter:
            "适配器安装完成：{{packageName}}",
          install_adapter_failed:
            "适配器 {{packageName}} 安装失败，请手动安装后重新执行 apply。",
          auto_install_blocked:
            "安装策略不允许自动安装 {{packageName}}；请手动执行：{{command}}",
          untrusted_extension:
            "已跳过未信任的扩展 {{packageName}}：未在 `extensions` 白名单中声明。",
          running_adapter: "正在运行适配器: {{name}}",
          adapter_failed: "运行适配器 {{name}} 出错: {{message}}",
          batch_rolled_back:
            "多目标 apply 未提交，因为至少一个目标在准备阶段失败。",
          dry_run_describe: "预览 Artifact 变更，不修改配置、lock 或 Artifact 根",
          check_describe:
            "只读检查：如需变更、存在漂移或存在未授权动作则以非零码退出",
          artifact_describe:
            "Artifact 形态：project|workspace|plugin|compatible-bundle|skill-plugin。默认保持现有 project/workspace 行为。OpenClaw 下 plugin 表示 Claude/Codex 兼容 bundle；Hermes 下 plugin 表示 skill-plugin。",
          scope_describe:
            "apply 边界：project 或 user。CLI 优先于 targets.<adapter>.scope；默认 project。",
          core: {
            shared_conflict: "{{first}} 和 {{second}} 对 {{file}} 的输出冲突。请统一共享内容，或使用独立工作区。",
            planned: "{{name}}：以下 {{count}} 项变更将被写入：",
            applied: "{{name}}：已应用以下 {{count}} 项变更：",
            conflict:
              "{{name}}：已阻塞——磁盘上的内容与上次应用后的状态不一致：",
            unauthorized: "{{name}}：已阻塞——以下变更需要授权：",
            no_change: "{{name}}：已是最新状态，无需变更",
            rolled_back: "{{name}}：apply 执行到一半失败，已回滚：{{message}}",
            confirmed: "{{name}}：已通过 Adapter 的目标原生路径确认",
            unconfirmed: "{{name}}：目标原生确认不可用",
            confirm_failed: "{{name}}：目标原生确认失败",
            capability_degraded:
              "target={{target}} capability={{capability}} level={{level}}（{{count}} 项能力将被降级或部分转换）",
            capability_unsupported:
              "target={{target}} capability={{capability}} level={{level}}（该目标不支持此能力，apply 已阻塞）",
            capability_unsupported_skipped:
              "target={{target}} capability={{capability}} level={{level}}（已为该目标跳过 {{count}} 项能力）",
            capability_unsupported_error:
              "target={{target}} 无法应用不支持的能力：{{capabilities}}",
            extension_check_unverified:
              "target={{target}} 无法通过回读验证所请求的 Extension 能力：{{capabilities}}",
            extension_check_read_failed:
              "target={{target}} 回读所请求的 Extension 能力失败：{{capabilities}}",
          },
          loaded_config: "已加载用户配置。",
          finished: "✨ Apply 命令执行完毕。",
          failed: "应用配置失败: {{message}}",
          watch_start: "\n[WATCH] 正在监听配置文件（jue）、AGENTS.md 与资产目录（.agents）变化...",
          watch_update: "\n[UPDATE] 检测到文件变化。正在重新应用...",
          watch_stop: "\n正在停止监听模式...",
        },
        init: {
          describe: "初始化项目 AI 配置",
          running: "正在初始化 ai-jue...",
          from_describe: "从指定 Adapter 抽离现有原生资产",
          adapter_describe: "要配置的目标 Adapter（可重复）",
          dry_run_describe: "预览抽离资产，不写入文件",
          yes_describe: "接受默认值，跳过交互提示",
          multiple_sources: "检测到多个来源 Adapter（{{names}}），请用 --from 指定。",
          select_source: "检测到多个来源 Adapter：\n{{names}}",
          source_selection_prompt: "来源 Adapter 编号：",
          invalid_source_selection: "无效的来源 Adapter 选择。",
          extracting: "正在从 {{source}} 抽离 Canonical 资产...",
          extract_preview: "Canonical 写入预览：{{count}} 个文件。",
          extracted: "已收录 {{count}} 个项目文件。",
          unchanged: "全部 {{count}} 个来源文件均与项目一致。",
          extract_conflicts: "Canonical 写入冲突：{{paths}}",
          config_preview: "已生成 jue.config.js 预览，未写入任何文件。",
          skip_install_auto: "预设 {{packageName}} 未安装；非交互 init 已跳过安装。",
          already_exists: "jue.config.js 已存在。",
          ask_create_config: "是否创建 jue.config.js？(Y/n) ",
          ask_preset: "请输入预设名称（默认: base）: ",
          created_config: "已创建 jue.config.js",
          ask_create_dir: "是否创建 .agents 目录结构？(y/N) ",
          created_dir:
            "已创建 .agents 目录。",
          skip_create_dir:
            "已跳过创建 .agents 目录。后续需要时可再添加。",
          skip_create_dir_auto:
            "在 apply 引导流程中已跳过 .agents 脚手架（仅作为渐进增强目录）。",
          ask_install_preset:
            "检测到预设包 {{packageName}} 未安装，是否现在安装？(Y/n) ",
          installing_preset:
            "正在安装预设 {{packageName}}，命令: {{command}}",
          installed_preset:
            "预设安装完成：{{packageName}}",
          install_preset_failed:
            "预设 {{packageName}} 安装失败，请手动安装后重新执行 apply。",
          skip_install_preset:
            "已跳过安装预设 {{packageName}}，apply 可能无法加载预设资产。",
          preset_already_installed:
            "预设已安装：{{packageName}}",
          dir_exists: ".agents 目录已存在。",
        },
        inspect: {
          describe: "只读查看 Preset、Capability、Adapter 和 Artifact",
          extension_describe: "要查看的 Extension 路径或 npm 包名",
          config_describe: "jue.config.js 文件或资产仓库目录路径",
          diagnostics_describe:
            "报告项目 Skill 链接模式；与 --extension 同时使用时还报告 Adapter 能力与 apply 就绪状态",
          no_target: "请指定 --diagnostics 或 --extension <path>（--capability/--preset/--target 尚未实现）。",
          invalid_extension: "❌ Extension 包元数据无效：",
          adapter_line: "Adapter：{{id}}",
          apply_readiness:
            "{{id}} 的 apply 就绪状态：{{status}}（待处理：{{pending}}，冲突：{{conflicts}}，未授权：{{unauthorized}}）",
          link_pattern_header: "链接模式 finding（{{count}}）：",
          link_pattern_none: "未发现项目层 Skill 链接模式。",
          link_pattern_finding: "[{{severity}}] {{code}}: {{path}}",
          link_pattern_remediation: "  {{remediation}}",
          failed: "查看失败: {{message}}",
        },
      },
    },
  },
};

export async function initI18n(lang?: string) {
  // Detector logic
  const detectLang = () => {
    if (lang) return lang;
    if (process.env.AI_JUE_LANG) return process.env.AI_JUE_LANG;

    const envLang = process.env.LANG || process.env.LANGUAGE || "";
    if (envLang.startsWith("zh")) return "zh";

    return "en";
  };

  await i18next.init({
    lng: detectLang(),
    fallbackLng: "en",
    resources,
    interpolation: {
      escapeValue: false,
    },
  });
}

export const t = i18next.t.bind(i18next);
export default i18next;
