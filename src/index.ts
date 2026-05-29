import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-ecosystems-repository-releases";
const VERSION = "0.1.0";
const SUBJECT_KIND = "ecosystems.repository.release";
const DEFAULT_API_URL = "https://repos.ecosyste.ms/api/v1";
const DEFAULT_WEB_URL = "https://repos.ecosyste.ms";

interface Config {
  apiUrl: string;
  webUrl: string;
  host: string;
  repository: string;
  mailto?: string;
  query?: string;
  limit: number;
}

interface EcosystemsRepositoryRelease {
  name?: string;
  uuid?: string;
  tag_name?: string;
  target_commitish?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  created_at?: string;
  author?: string | null;
  assets?: unknown[];
  last_synced_at?: string;
  html_url?: string | null;
  release_url?: string;
  tag_url?: string;
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readConfig(): Config {
  const host = optionalEnv("ECOSYSTEMS_HOST");
  const repository = optionalEnv("ECOSYSTEMS_REPOSITORY");
  if (!host) throw new Error("ECOSYSTEMS_HOST is required");
  if (!repository) throw new Error("ECOSYSTEMS_REPOSITORY is required");
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("ECOSYSTEMS_API_URL"), DEFAULT_API_URL),
    webUrl: normalizeBaseUrl(optionalEnv("ECOSYSTEMS_WEB_URL"), DEFAULT_WEB_URL),
    host,
    repository,
    mailto: optionalEnv("ECOSYSTEMS_MAILTO"),
    query: optionalEnv("ECOSYSTEMS_QUERY"),
    limit: readPositiveInt(optionalEnv("ECOSYSTEMS_LIMIT"), 100, 1000),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function repositoryPath(host: string, repository: string): string {
  return `/hosts/${encodeURIComponent(host)}/repositories/${encodeURIComponent(repository)}`;
}

function repositoryReleasesPath(host: string, repository: string): string {
  return `${repositoryPath(host, repository)}/releases`;
}

function repositoryReleasePath(host: string, repository: string, release: string): string {
  return `${repositoryReleasesPath(host, repository)}/${encodeURIComponent(release)}`;
}

function releaseTag(release: EcosystemsRepositoryRelease): string {
  return release.tag_name ?? release.name ?? release.uuid ?? "unknown";
}

function releaseSubjectId(host: string, repository: string, release: string): string {
  return `${SUBJECT_KIND}:${encodePart(host)}:${encodePart(repository)}:${encodePart(release)}`;
}

function parseReleaseId(id: string): { host: string; repository: string; release: string } {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const [host, repository, release, ...extra] = raw.split(":");
  if (!host || !repository || !release || extra.length > 0) {
    throw new Error(`expected id '${SUBJECT_KIND}:<host>:<repository>:<release>', got '${id}'`);
  }
  return { host: decodePart(host), repository: decodePart(repository), release: decodePart(release) };
}

function toIso(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const millis = Date.parse(value);
  return Number.isFinite(millis) ? new Date(millis).toISOString() : undefined;
}

function nativeStatus(release: EcosystemsRepositoryRelease): string {
  if (release.draft) return "draft";
  if (release.prerelease) return "prerelease";
  return "published";
}

function statusFromRelease(release: EcosystemsRepositoryRelease): SubjectStatus {
  if (release.draft) return "in-progress";
  return "done";
}

function priorityFromRelease(release: EcosystemsRepositoryRelease): number {
  if (release.draft) return 3;
  if (release.prerelease) return 2;
  return 1;
}

function labelsFromRelease(config: Config, release: EcosystemsRepositoryRelease): string[] {
  const labels = new Set<string>([config.host, config.repository, releaseTag(release), nativeStatus(release)]);
  if (release.target_commitish) labels.add(`branch:${release.target_commitish}`);
  if (release.author) labels.add(`author:${release.author}`);
  return [...labels];
}

function firstBodyLine(body: string | undefined): string | undefined {
  const line = body?.split(/\r?\n/).map((part) => part.trim()).find(Boolean);
  if (!line) return undefined;
  return line.length > 240 ? `${line.slice(0, 237)}...` : line;
}

function webUrl(config: Config, release: EcosystemsRepositoryRelease): string {
  return release.html_url ?? `${config.webUrl}/hosts/${encodeURIComponent(config.host)}/repositories/${encodeURIComponent(config.repository)}/releases/${encodeURIComponent(releaseTag(release))}`;
}

function subjectFromRelease(config: Config, release: EcosystemsRepositoryRelease, fetchedAt = new Date().toISOString()): Subject {
  const tag = releaseTag(release);
  const timestamp = toIso(release.published_at) ?? toIso(release.created_at) ?? fetchedAt;
  return {
    id: releaseSubjectId(config.host, config.repository, tag),
    kind: SUBJECT_KIND,
    title: `ecosyste.ms ${config.host} ${config.repository} ${tag}`,
    description: firstBodyLine(release.body) ?? release.name ?? `ecosyste.ms repository release metadata for ${config.repository} ${tag}`,
    status: statusFromRelease(release),
    created_at: toIso(release.created_at) ?? timestamp,
    updated_at: toIso(release.last_synced_at) ?? timestamp,
    labels: labelsFromRelease(config, release),
    assignee: release.author ?? undefined,
    url: webUrl(config, release),
    native_status: nativeStatus(release),
    priority: priorityFromRelease(release),
    custom: {
      host: config.host,
      repository: config.repository,
      release: tag,
      name: release.name,
      uuid: release.uuid,
      target_commitish: release.target_commitish,
      draft: release.draft,
      prerelease: release.prerelease,
      published_at: release.published_at,
      author: release.author,
      asset_count: release.assets?.length ?? 0,
      html_url: release.html_url,
      release_api_url: release.release_url ?? `${config.apiUrl}${repositoryReleasePath(config.host, config.repository, tag)}`,
      tag_url: release.tag_url,
      raw: release,
    },
  };
}

function matchesConfiguredFilters(config: Config, release: EcosystemsRepositoryRelease): boolean {
  if (!config.query) return true;
  const needle = config.query.toLowerCase();
  const haystack = [
    config.host,
    config.repository,
    releaseTag(release),
    nativeStatus(release),
    release.name,
    release.author,
    release.target_commitish,
    firstBodyLine(release.body),
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, release: EcosystemsRepositoryRelease, params: SubjectListParams): boolean {
  if (!matchesConfiguredFilters(config, release)) return false;
  const subject = subjectFromRelease(config, release);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

class EcosystemsRepositoryReleasesClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    if (this.config.mailto) url.searchParams.set("mailto", this.config.mailto);
    const headers: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME})`,
    };
    if (this.config.mailto) headers.From = this.config.mailto;
    const response = await fetch(url, { headers });
    const text = await response.text();
    if (!response.ok) throw new Error(`ecosyste.ms Repos API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async list(): Promise<EcosystemsRepositoryRelease[]> {
    return this.requestJson<EcosystemsRepositoryRelease[]>(repositoryReleasesPath(this.config.host, this.config.repository), { per_page: this.config.limit });
  }

  async get(host: string, repository: string, release: string): Promise<EcosystemsRepositoryRelease> {
    return this.requestJson<EcosystemsRepositoryRelease>(repositoryReleasePath(host, repository, release));
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: EcosystemsRepositoryReleasesClient; config: Config } | null = null;
  const runtime = (): { client: EcosystemsRepositoryReleasesClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new EcosystemsRepositoryReleasesClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const releases = await client.list();
      return {
        subjects: releases.filter((release) => matchesFilters(config, release, params)).map((release) => subjectFromRelease(config, release)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      const id = parseReleaseId(params.id);
      return subjectFromRelease(config, await client.get(id.host, id.repository, id.release));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["published", "prerelease", "draft"],
        status_dispatch_hints: [
          { native_status: "published", status: "done" },
          { native_status: "prerelease", status: "done" },
          { native_status: "draft", status: "in-progress" },
        ],
        custom_fields: ["host", "repository", "release", "name", "uuid", "target_commitish", "draft", "prerelease", "published_at", "author", "asset_count", "html_url", "release_api_url", "tag_url", "raw"],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.list();
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export { EcosystemsRepositoryReleasesClient, firstBodyLine, labelsFromRelease, matchesConfiguredFilters, matchesFilters, nativeStatus, parseReleaseId, priorityFromRelease, releaseSubjectId, releaseTag, repositoryPath, repositoryReleasePath, repositoryReleasesPath, statusFromRelease, subjectFromRelease, toIso, webUrl };

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "ecosyste.ms repository releases subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "ECOSYSTEMS_HOST", description: "ecosyste.ms repository host name, for example GitHub, GitLab, or Bitbucket.", required: true },
    { name: "ECOSYSTEMS_REPOSITORY", description: "Repository full name to query, for example facebook/react.", required: true },
    { name: "ECOSYSTEMS_API_URL", description: `Optional ecosyste.ms Repos API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "ECOSYSTEMS_WEB_URL", description: `Optional ecosyste.ms Repos web base URL. Defaults to ${DEFAULT_WEB_URL}.`, required: false },
    { name: "ECOSYSTEMS_MAILTO", description: "Optional email address for ecosyste.ms polite API rate-limit pool.", required: false },
    { name: "ECOSYSTEMS_QUERY", description: "Optional local text query applied to list calls.", required: false },
    { name: "ECOSYSTEMS_LIMIT", description: "Optional list page size from 1 to 1000. Defaults to 100.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
