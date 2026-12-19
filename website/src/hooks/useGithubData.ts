import { useEffect, useState } from "react";

export const REPO_URL = "https://github.com/amzolfaghari/Seam";
export const LATEST_RELEASE_PAGE = "https://github.com/amzolfaghari/Seam/releases/latest";
export const RELEASES_PAGE = "https://github.com/amzolfaghari/Seam/releases";
export const RELEASE_WORKFLOW_URL =
  "https://github.com/amzolfaghari/Seam/blob/main/.github/workflows/release.yml";
export const PROTOCOL_DOC_URL =
  "https://github.com/amzolfaghari/Seam/blob/main/docs/PROTOCOL.md";
export const LICENSE_URL = "https://github.com/amzolfaghari/Seam/blob/main/LICENSE";
export const ISSUES_URL = "https://github.com/amzolfaghari/Seam/issues";
export const README_EN_URL = "https://github.com/amzolfaghari/Seam/blob/main/README.md";
export const README_FA_URL = "https://github.com/amzolfaghari/Seam/blob/main/README.fa.md";

const RELEASE_API = "https://api.github.com/repos/amzolfaghari/Seam/releases/latest";
const REPO_API = "https://api.github.com/repos/amzolfaghari/Seam";
const CACHE_KEY = "seam_gh_meta_v1";

export interface ReleaseAssetInfo {
  name: string;
  url: string;
  size: number;
}

export interface GithubData {
  tagName: string;
  publishedAt: string | null;
  releaseUrl: string;
  stars: number | null;
  loading: boolean;
  isFallback: boolean;
  assets: {
    appimage: ReleaseAssetInfo | null;
    deb: ReleaseAssetInfo | null;
    rpm: ReleaseAssetInfo | null;
    apk: ReleaseAssetInfo | null;
  };
}

interface RawGhAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface RawGhRelease {
  tag_name?: string;
  published_at?: string;
  html_url?: string;
  assets?: RawGhAsset[];
}

interface RawGhRepo {
  stargazers_count?: number;
}

const FALLBACK_DATA: GithubData = {
  tagName: "v0.1.2",
  publishedAt: null,
  releaseUrl: LATEST_RELEASE_PAGE,
  stars: null,
  loading: false,
  isFallback: true,
  assets: {
    appimage: null,
    deb: null,
    rpm: null,
    apk: null,
  },
};

function parseAssets(rawAssets: RawGhAsset[] | undefined): GithubData["assets"] {
  const list = Array.isArray(rawAssets) ? rawAssets : [];
  const toInfo = (a: RawGhAsset | undefined): ReleaseAssetInfo | null => {
    if (!a?.name || !a?.browser_download_url) return null;
    return {
      name: a.name,
      url: a.browser_download_url,
      size: typeof a.size === "number" ? a.size : 0,
    };
  };

  return {
    appimage: toInfo(list.find((a) => /\.AppImage$/i.test(a.name ?? ""))),
    deb: toInfo(list.find((a) => /\.deb$/i.test(a.name ?? ""))),
    rpm: toInfo(list.find((a) => /\.rpm$/i.test(a.name ?? ""))),
    apk: toInfo(list.find((a) => /\.apk$/i.test(a.name ?? ""))),
  };
}

export function useGithubData(): GithubData {
  const [data, setData] = useState<GithubData>(() => {
    try {
      const cached = sessionStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as GithubData;
        if (parsed?.tagName) {
          return { ...parsed, loading: false };
        }
      }
    } catch {
      // ignore storage errors
    }
    return { ...FALLBACK_DATA, loading: true };
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [relRes, repoRes] = await Promise.allSettled([
          fetch(RELEASE_API, { headers: { Accept: "application/vnd.github+json" } }),
          fetch(REPO_API, { headers: { Accept: "application/vnd.github+json" } }),
        ]);

        let tagName = FALLBACK_DATA.tagName;
        let publishedAt: string | null = null;
        let releaseUrl = LATEST_RELEASE_PAGE;
        let assets = FALLBACK_DATA.assets;
        let isFallback = true;

        if (relRes.status === "fulfilled" && relRes.value.ok) {
          const relJson = (await relRes.value.json()) as RawGhRelease;
          if (relJson.tag_name) {
            tagName = relJson.tag_name;
            publishedAt = relJson.published_at ?? null;
            releaseUrl = relJson.html_url || LATEST_RELEASE_PAGE;
            assets = parseAssets(relJson.assets);
            isFallback = false;
          }
        }

        let stars: number | null = null;
        if (repoRes.status === "fulfilled" && repoRes.value.ok) {
          const repoJson = (await repoRes.value.json()) as RawGhRepo;
          if (typeof repoJson.stargazers_count === "number") {
            stars = repoJson.stargazers_count;
          }
        }

        if (cancelled) return;

        const next: GithubData = {
          tagName,
          publishedAt,
          releaseUrl,
          stars,
          loading: false,
          isFallback,
          assets,
        };
        setData(next);
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
      } catch {
        if (!cancelled) {
          setData(FALLBACK_DATA);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return data;
}
