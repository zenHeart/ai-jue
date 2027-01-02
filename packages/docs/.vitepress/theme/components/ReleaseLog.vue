<script setup lang="ts">
import releasesData from "../../../releases/releases.json";

const releases = Array.isArray(releasesData) ? releasesData : releasesData.default;
const props = withDefaults(defineProps<{ locale?: "zh" | "en" }>(), { locale: "zh" });

function formatDate(value: string) {
  return new Intl.DateTimeFormat(props.locale === "en" ? "en-US" : "zh-CN", {
    year: "numeric",
    month: props.locale === "en" ? "short" : "2-digit",
    day: "numeric",
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

const registryVerified = (release: { verification?: { registryVerified?: boolean } }) =>
  release.verification?.registryVerified === true;

function statusLabel(status: string) {
  if (props.locale === "en") {
    return status === "published" ? "Published" : status === "partial" ? "Partial" : "Verifying";
  }
  return status === "published" ? "已发布" : status === "partial" ? "部分完成" : "验证中";
}
</script>

<template>
  <div class="release-log" :aria-label="locale === 'en' ? 'Jue release history' : 'Jue 发布记录'">
    <article v-for="release in releases" :key="`${release.version}-${release.sourceCommit}`" class="release-card">
      <header class="release-card__header">
        <div>
          <p class="release-card__eyebrow">{{ formatDate(release.releaseDate) }}</p>
          <h2>Jue {{ release.version }}</h2>
        </div>
        <span class="release-status" :data-status="release.status">{{ statusLabel(release.status) }}</span>
      </header>

      <p class="release-card__summary">{{ release.summary }}</p>

      <dl class="release-facts">
        <div>
          <dt>npm</dt>
          <dd>
            <span class="release-check">{{ registryVerified(release) ? "✓" : "!" }}</span>
            {{ registryVerified(release)
              ? (locale === "en" ? "Published and Registry-verified" : "已发布并完成 Registry 校验")
              : (locale === "en" ? "Published, Registry verification pending" : "已发布，Registry 校验待完成") }}
          </dd>
        </div>
        <div>
          <dt>{{ locale === "en" ? "Site" : "站点" }}</dt>
          <dd><span class="release-check">✓</span> {{ locale === "en" ? "Release record generated" : "发布记录已生成" }}</dd>
        </div>
        <div>
          <dt>{{ locale === "en" ? "Source" : "源码" }}</dt>
          <dd><code>{{ release.sourceCommit.slice(0, 8) }}</code></dd>
        </div>
      </dl>

      <details class="release-packages">
        <summary>{{ release.packages.length }} {{ locale === "en" ? "npm packages" : "个 npm 包" }}</summary>
        <ul>
          <li v-for="pkg in release.packages" :key="pkg.name">
            <a :href="pkg.npmVersionUrl" target="_blank" rel="noreferrer">{{ pkg.name }}@{{ pkg.version }}</a>
          </li>
        </ul>
      </details>

      <details class="release-evidence">
        <summary>{{ locale === "en" ? "View release evidence" : "查看发布依据" }}</summary>
        <ul>
          <li>npm {{ locale === "en" ? "status" : "状态" }}：{{ release.channels.npm.status }}</li>
          <li>Registry {{ locale === "en" ? "verification" : "校验" }}：{{ release.verification.registryVerified ? (locale === "en" ? "passed" : "通过") : (locale === "en" ? "incomplete" : "未完成") }}</li>
          <li>GitHub Release：{{ locale === "en" ? "optional sync" : "可选同步项" }}</li>
          <li v-if="release.verification.workflowUrl"><a :href="release.verification.workflowUrl" target="_blank" rel="noreferrer">{{ locale === "en" ? "View release workflow" : "查看发布工作流" }}</a></li>
        </ul>
      </details>
    </article>
  </div>
</template>
