import i18next from "i18next";

const resources = {
  en: {
    translation: {
      common: {
        error: "Error: {{message}}",
        warning: "Warning: {{message}}",
        success: "Success: {{message}}",
        lang_describe: "Runtime language override (e.g. en, zh)",
        verbose_describe: "Run with verbose logging",
        demand_command: "You need at least one command before moving on",
        deprecated_command:
          "Deprecated: `jue {{command}}` is a legacy command and will be removed in a future release. Use `{{replacement}}` instead.",
      },
      commands: {
        apply: {
          describe: "Apply AI configurations based on ai.config.js",
          watch_describe: "Watch for changes and re-apply automatically",
          adapter_describe:
            "Specify adapters to run (repeatable or comma-separated), e.g. --adapter cursor --adapter claude",
          adapter_typo_option:
            "Detected --adpater option typo. Treated as --adapter.",
          all_describe: "Run all discovered adapters (-a)",
          from_describe: "Read Canonical assets directly from this source Adapter",
          from_frozen_error: "--frozen cannot be combined with --from; frozen applies to resolved Capability Sources.",
          config_describe: "Path to ai.config.js or an asset repository directory",
          skip_unsupported_describe: "Skip Capability subsets that a target declares unsupported",
          running: "\n🚀 Running apply command...",
          no_config_detected:
            "No ai/jue config file detected in current project.",
          ask_init_before_apply:
            "Run interactive initialization now? (Y/n)",
          no_config_non_interactive:
            "Non-interactive mode cannot run initialization. Please run `jue init` first or create ai.config.js.",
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
            "Multiple selection supported. Enter numbers or adapter names separated by commas/spaces (for example: 1,3 or cursor claude). Enter \"all\" to select all.",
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
            "Automatic installation is only allowed for built-in Adapters. Skipping {{packageName}}; install it manually via: {{command}}",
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
            "Artifact shape: project|workspace|plugin|compatible-bundle|skill-plugin (alias of --artifact-kind). Defaults keep today's project/workspace apply. OpenClaw plugin means a Claude/Codex-compatible bundle; Hermes plugin means skill-plugin.",
          scope_describe:
            "Apply boundary: project or user. CLI overrides targets.<adapter>.scope; default is project.",
          core: {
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
          },
          loaded_config: "Loaded user config.",
          finished: "✨ Apply command finished.",
          failed: "Failed to apply configuration: {{message}}",
          watch_start:
            "\n[WATCH] Watching config files (ai/jue), AGENTS.md, and asset directories (.ai/.jue)...",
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
          extracted: "Extracted {{count}} Canonical file(s) into .ai/.",
          extract_conflicts: "Canonical write conflicts: {{paths}}",
          config_preview: "ai.config.js preview generated; no files were written.",
          skip_install_auto: "Preset {{packageName}} is not installed; non-interactive init skipped installation.",
          already_exists: "ai.config.js already exists.",
          ask_create_config: "Create ai.config.js? (Y/n) ",
          ask_preset: "Enter preset name (default: base): ",
          created_config: "Created ai.config.js",
          ask_create_dir: "Create .ai directory structure? (y/N) ",
          created_dir:
            "Created .ai directory with AGENTS.md, rules/, commands/, skills/, agents/, hooks/, tools/ subdirectories.",
          skip_create_dir:
            "Skipped creating .ai directory. You can add it later when needed.",
          skip_create_dir_auto:
            "Skipped .ai scaffold in guided apply flow (progressive enhancement only).",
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
          dir_exists: ".ai directory already exists.",
        },
        check: {
          describe: "Check for updates of presets and core",
          checking: "Checking for updates...",
          up_to_date: "Everything is up to date.",
          updates_available: "Updates available for: {{packages}}",
          failed: "Failed to check for updates: {{message}}",
        },
        list: {
          describe: "List all active presets and assets",
          active_presets: "Active Presets:",
          assets_found: "Assets found in current configuration:",
          no_presets: "No presets active.",
        },
        capability: {
          describe: "Manage ai.capabilities Capability Source references",
          update: {
            describe:
              "Re-resolve Capability Source references and rewrite ai-jue.lock (all references, or a single named one)",
            name_describe: "Name of a single ai.capabilities entry to update",
            updating_all: "Re-resolving all Capability Source references...",
            updating_one: "Re-resolving Capability Source \"{{name}}\"...",
            none: "No ai.capabilities references were found to update.",
            unknown: "Unknown Capability \"{{name}}\": not found among resolved ai.capabilities references.",
            success_all: "✨ Updated {{count}} Capability Source reference(s) and rewrote ai-jue.lock.",
            success_one: "✨ Updated Capability Source \"{{name}}\" and rewrote ai-jue.lock.",
            failed: "Failed to update Capability Source references: {{message}}",
          },
        },
        validate: {
          describe: "Validate ai.config.js and assets",
          validating: "Validating configuration and assets...",
          valid: "✨ Configuration and assets are valid.",
          invalid: "❌ Validation failed:",
        },
        extension: {
          describe: "Author commands for Extension packages",
          validate: {
            describe: "Validate an Extension package's npm metadata, optionally loading it",
            path_describe: "Path or npm package name of the Extension to validate",
            load_describe:
              "Load the default export in a guarded import and validate its Adapters",
            fixtures_describe:
              "Directory whose immediate subdirectories are native fixtures; runs the first Adapter's read() against each and checks the result against CanonicalDocumentSchema (implies --load)",
            valid: "✨ Extension package metadata is valid.",
            loaded: "✨ Extension loaded. Adapter id(s): {{ids}}",
            invalid: "❌ Extension package metadata is invalid:",
            failed: "Failed to load Extension: {{message}}",
          },
        },
        inspect: {
          describe: "Read-only inspection of Presets, Capabilities, Adapters, and Artifacts",
          extension_describe: "Path or npm package name of the Extension to inspect",
          config_describe: "Path to ai.config.js or an asset repository directory",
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
        "create-preset": {
          describe: "Create a new AI-Jue preset project structure",
          running: "Creating new preset: {{name}}...",
          success: "✨ Preset {{name}} created successfully at {{path}}",
          failed: "Failed to create preset: {{message}}",
          ask_name: "Enter preset name: ",
          invalid_name:
            "Invalid preset name \"{{name}}\". Use only letters, digits, hyphens, or underscores, starting with a letter or digit (no path separators or '..').",
        },
        format: {
          describe: "Migrate existing AI tool configs to .ai directory",
          write_describe: "Execute migration (default: dry-run)",
          force_describe: "Force overwrite existing files",
          scanning: "🔍 Scanning for AI tool configurations...",
          detecting: "Detecting configurations...",
          no_configs: "No AI tool configurations detected.",
          supported_tools: "Supported tools: cursor, claude, trae, opencode",
          detected_count: "Detected {{count}} tool(s): {{names}}",
          plan_header: "\n📋 Migration Plan\n",
          detected_tools_header: "Detected Tools:",
          summary_header: "\nSummary:",
          summary_total: "  Total items: {{total}}",
          summary_safe: "  Safe to migrate: {{count}}",
          summary_conflicts: "  Conflicts: {{count}}",
          summary_review: "  Needs manual review: {{count}}",
          items_header: "\nItems to migrate:\n",
          conflict_label: "Conflict: {{resolution}}",
          dry_run_hint: "\n📌 This is a dry-run. Use --write to execute migration.",
          conflict_warn: "\n⚠️  {{count}} conflict(s) detected. Use --force to overwrite, or resolve manually.",
          migrating: "Migrating configurations...",
          migrated_item: "Migrated: {{source}} → {{target}}",
          skipped_conflict: "Skipped (conflict): {{source}}",
          migration_success: "✨ Migration completed!",
          next_steps_header: "\nNext steps:",
          next_step_review: "  1. Review the migrated files in .ai/",
          next_step_config: "  2. Update your ai.config.js to use the new structure",
          next_step_apply: "  3. Run 'npx jue apply' to generate tool-specific configs",
          migration_failed: "Migration failed: {{message}}",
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
        lang_describe: "运行时语言覆盖（如 en、zh）",
        deprecated_command:
          "已废弃：`jue {{command}}` 为历史命令，将在后续版本移除。请改用 `{{replacement}}`。",
      },
      commands: {
        apply: {
          describe: "基于 ai.config.js 应用 AI 配置",
          watch_describe: "监听文件变化并自动重新应用",
          adapter_describe:
            "指定要执行的适配器（可重复或逗号分隔），例如 --adapter cursor --adapter claude",
          adapter_typo_option:
            "检测到 --adpater 参数拼写错误，已按 --adapter 处理。",
          all_describe: "执行全部已发现的适配器（-a）",
          from_describe: "直接从指定来源 Adapter 读取 Canonical 资产",
          from_frozen_error: "--frozen 不能与 --from 同时使用；--frozen 用于已解析的 Capability Source。",
          config_describe: "ai.config.js 文件或资产仓库目录路径",
          skip_unsupported_describe: "跳过目标声明不支持的能力子集",
          running: "\n🚀 正在运行 apply 命令...",
          no_config_detected:
            "当前项目未检测到 ai/jue 配置文件。",
          ask_init_before_apply:
            "是否现在执行交互式初始化？(Y/n)",
          no_config_non_interactive:
            "当前为非交互模式，无法自动初始化。请先执行 `jue init` 或创建 ai.config.js。",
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
            "支持多选。请输入编号或适配器名称，多个可用逗号或空格分隔（例如：1,3 或 cursor claude）。输入 all 表示全部。",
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
            "自动安装仅允许内置 Adapter，已跳过 {{packageName}}；请手动安装：{{command}}",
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
            "Artifact 形态：project|workspace|plugin|compatible-bundle|skill-plugin（--artifact-kind 别名）。默认保持现有 project/workspace 行为。OpenClaw 下 plugin 表示 Claude/Codex 兼容 bundle；Hermes 下 plugin 表示 skill-plugin。",
          scope_describe:
            "apply 边界：project 或 user。CLI 优先于 targets.<adapter>.scope；默认 project。",
          core: {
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
          },
          loaded_config: "已加载用户配置。",
          finished: "✨ Apply 命令执行完毕。",
          failed: "应用配置失败: {{message}}",
          watch_start: "\n[WATCH] 正在监听配置文件（ai/jue）、AGENTS.md 与资产目录（.ai/.jue）变化...",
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
          extracted: "已抽离 {{count}} 个 Canonical 文件到 .ai/。",
          extract_conflicts: "Canonical 写入冲突：{{paths}}",
          config_preview: "已生成 ai.config.js 预览，未写入任何文件。",
          skip_install_auto: "预设 {{packageName}} 未安装；非交互 init 已跳过安装。",
          already_exists: "ai.config.js 已存在。",
          ask_create_config: "是否创建 ai.config.js？(Y/n) ",
          ask_preset: "请输入预设名称（默认: base）: ",
          created_config: "已创建 ai.config.js",
          ask_create_dir: "是否创建 .ai 目录结构？(y/N) ",
          created_dir:
            "已创建 .ai 目录及 AGENTS.md、rules/、commands/、skills/、agents/、hooks/、tools/ 子目录。",
          skip_create_dir:
            "已跳过创建 .ai 目录。后续需要时可再添加。",
          skip_create_dir_auto:
            "在 apply 引导流程中已跳过 .ai 脚手架（仅作为渐进增强目录）。",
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
          dir_exists: ".ai 目录已存在。",
        },
        check: {
          describe: "检查预设和核心包的更新",
          checking: "正在检查更新...",
          up_to_date: "所有包均已是最新版本。",
          updates_available: "以下包有可用更新: {{packages}}",
          failed: "检查更新失败: {{message}}",
        },
        list: {
          describe: "列出所有活跃的预设和资产",
          active_presets: "当前活跃预设:",
          assets_found: "当前配置中找到的资产:",
          no_presets: "当前无活跃预设。",
        },
        capability: {
          describe: "管理 ai.capabilities 引用",
          update: {
            describe: "重新解析 Capability Source 引用并重写 ai-jue.lock（可只更新单个引用）",
            name_describe: "要更新的单个 ai.capabilities 引用名称",
            updating_all: "正在重新解析全部 Capability Source 引用...",
            updating_one: "正在重新解析 Capability Source \"{{name}}\"...",
            none: "未找到任何 ai.capabilities 引用，无需更新。",
            unknown: "未知 Capability \"{{name}}\"：在已解析的 ai.capabilities 引用中未找到。",
            success_all: "✨ 已更新 {{count}} 个 Capability Source 引用并重写 ai-jue.lock。",
            success_one: "✨ 已更新 Capability Source \"{{name}}\" 并重写 ai-jue.lock。",
            failed: "更新 Capability Source 引用失败: {{message}}",
          },
        },
        validate: {
          describe: "校验 ai.config.js 和资产的合法性",
          validating: "正在校验配置和资产...",
          valid: "✨ 配置和资产有效。",
          invalid: "❌ 校验失败:",
        },
        extension: {
          describe: "面向 Extension 包作者的命令",
          validate: {
            describe: "校验 Extension 包的 npm 元数据，可选择性加载入口",
            path_describe: "要校验的 Extension 路径或 npm 包名",
            load_describe: "在隔离导入中加载默认导出并校验其 Adapter",
            fixtures_describe:
              "目录，其直接子目录均为原生 fixture；对每个子目录调用首个 Adapter 的 read() 并按 CanonicalDocumentSchema 校验结果（隐含 --load）",
            valid: "✨ Extension 包元数据有效。",
            loaded: "✨ Extension 已加载。Adapter id：{{ids}}",
            invalid: "❌ Extension 包元数据无效：",
            failed: "加载 Extension 失败: {{message}}",
          },
        },
        inspect: {
          describe: "只读查看 Preset、Capability、Adapter 和 Artifact",
          extension_describe: "要查看的 Extension 路径或 npm 包名",
          config_describe: "ai.config.js 文件或资产仓库目录路径",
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
        "create-preset": {
          describe: "创建一个新的 AI-Jue 预设项目结构",
          running: "正在创建新预设: {{name}}...",
          success: "✨ 预设 {{name}} 已成功创建于 {{path}}",
          failed: "创建预设失败: {{message}}",
          ask_name: "请输入预设名称: ",
          invalid_name:
            "无效的预设名称 \"{{name}}\"：仅允许字母、数字、连字符或下划线，且须以字母或数字开头（禁止路径分隔符与 '..'）。",
        },
        format: {
          describe: "将现有 AI 工具配置迁移到 .ai 目录",
          write_describe: "执行迁移（默认为 dry-run）",
          force_describe: "强制覆盖现有文件",
          scanning: "🔍 正在扫描 AI 工具配置...\n",
          detecting: "正在检测配置...",
          no_configs: "未检测到 AI 工具配置。",
          supported_tools: "支持的工具：cursor, claude, trae, opencode",
          detected_count: "检测到 {{count}} 个工具：{{names}}",
          plan_header: "\n📋 迁移计划\n",
          detected_tools_header: "检测到的工具：",
          summary_header: "\n概览：",
          summary_total: "  总计项目：{{total}}",
          summary_safe: "  可安全迁移：{{count}}",
          summary_conflicts: "  冲突项：{{count}}",
          summary_review: "  需人工复核：{{count}}",
          items_header: "\n待迁移项目：\n",
          conflict_label: "冲突：{{resolution}}",
          dry_run_hint: "\n📌 当前为 dry-run 模式。使用 --write 执行实际迁移。",
          conflict_warn: "\n⚠️  检测到 {{count}} 处冲突。使用 --force 强制覆盖，或手动处理。",
          migrating: "正在迁移配置...",
          migrated_item: "已迁移：{{source}} → {{target}}",
          skipped_conflict: "已跳过（冲突）：{{source}}",
          migration_success: "✨ 迁移完成！",
          next_steps_header: "\n后续步骤：",
          next_step_review: "  1. 检查 .ai/ 目录下的迁移文件",
          next_step_config: "  2. 更新 ai.config.js 以启用新结构",
          next_step_apply: "  3. 运行 'npx jue apply' 生成工具特定的配置文件",
          migration_failed: "迁移失败：{{message}}",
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
