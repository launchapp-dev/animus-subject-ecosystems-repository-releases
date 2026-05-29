import { describe, expect, it } from "vitest";
import {
  firstBodyLine,
  labelsFromRelease,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseReleaseId,
  priorityFromRelease,
  releaseSubjectId,
  releaseTag,
  repositoryPath,
  repositoryReleasePath,
  repositoryReleasesPath,
  statusFromRelease,
  subjectFromRelease,
  toIso,
  webUrl,
} from "./index";

const config = {
  apiUrl: "https://repos.ecosyste.ms/api/v1",
  webUrl: "https://repos.ecosyste.ms",
  host: "GitHub",
  repository: "facebook/react",
  limit: 100,
};

const release = {
  name: "19.2.4 (January 26th, 2026)",
  uuid: "279999398",
  tag_name: "v19.2.4",
  target_commitish: "main",
  body: "\n## React Server Components\n\n- Harden Server Components",
  draft: false,
  prerelease: false,
  published_at: "2026-01-26T18:29:43.000Z",
  created_at: "2026-02-16T19:20:37.303Z",
  author: "eps1lon",
  assets: [],
  last_synced_at: "2026-02-16T19:20:33.513Z",
  html_url: "https://github.com/facebook/react/releases/tag/v19.2.4",
  release_url: "https://repos.ecosyste.ms/api/v1/hosts/GitHub/repositories/facebook%2Freact/releases/v19.2.4",
  tag_url: "https://repos.ecosyste.ms/api/v1/hosts/GitHub/repositories/facebook%2Freact/tags/v19.2.4",
};

describe("ecosyste.ms repository release helpers", () => {
  it("builds paths and encoded ids", () => {
    expect(repositoryPath("GitHub", "facebook/react")).toBe("/hosts/GitHub/repositories/facebook%2Freact");
    expect(repositoryReleasesPath("GitHub", "facebook/react")).toBe("/hosts/GitHub/repositories/facebook%2Freact/releases");
    expect(repositoryReleasePath("GitHub", "facebook/react", "v19.2.4")).toBe("/hosts/GitHub/repositories/facebook%2Freact/releases/v19.2.4");
    const id = releaseSubjectId("GitLab", "group/subgroup/project", "release:1");
    expect(parseReleaseId(id)).toEqual({ host: "GitLab", repository: "group/subgroup/project", release: "release:1" });
  });

  it("maps releases to subjects", () => {
    const subject = subjectFromRelease(config, release);
    expect(subject.id).toBe("ecosystems.repository.release:GitHub:facebook%2Freact:v19.2.4");
    expect(subject.kind).toBe("ecosystems.repository.release");
    expect(subject.status).toBe("done");
    expect(subject.native_status).toBe("published");
    expect(subject.assignee).toBe("eps1lon");
    expect(subject.custom?.asset_count).toBe(0);
  });

  it("maps status bands", () => {
    expect(releaseTag(release)).toBe("v19.2.4");
    expect(nativeStatus(release)).toBe("published");
    expect(statusFromRelease(release)).toBe("done");
    expect(priorityFromRelease(release)).toBe(1);
    const draft = { ...release, draft: true };
    expect(nativeStatus(draft)).toBe("draft");
    expect(statusFromRelease(draft)).toBe("in-progress");
  });

  it("extracts labels, descriptions, and URLs", () => {
    expect(firstBodyLine(release.body)).toBe("## React Server Components");
    expect(labelsFromRelease(config, release)).toEqual(["GitHub", "facebook/react", "v19.2.4", "published", "branch:main", "author:eps1lon"]);
    expect(webUrl(config, release)).toBe("https://github.com/facebook/react/releases/tag/v19.2.4");
    expect(webUrl(config, { ...release, html_url: null })).toBe("https://repos.ecosyste.ms/hosts/GitHub/repositories/facebook%2Freact/releases/v19.2.4");
  });

  it("filters by query and list params", () => {
    expect(matchesConfiguredFilters(config, release)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, query: "server components" }, release)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, query: "does-not-match" }, release)).toBe(false);
    expect(matchesFilters(config, release, { status: ["done"] })).toBe(true);
    expect(matchesFilters(config, release, { labels_all: ["GitHub", "author:eps1lon"] })).toBe(true);
  });

  it("normalizes timestamps", () => {
    expect(toIso("2026-01-26T18:29:43.000Z")).toBe("2026-01-26T18:29:43.000Z");
    expect(toIso(undefined)).toBeUndefined();
  });
});
