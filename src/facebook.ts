import { config } from "./config.js";

const BASE = `https://graph.facebook.com/${config.graphVersion}`;

async function graph<T>(method: "GET" | "POST", path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${BASE}/${path}`);
  const body = new URLSearchParams({ ...params, access_token: config.pageToken });

  let res: Response;
  if (method === "GET") {
    body.forEach((v, k) => url.searchParams.set(k, v));
    res = await fetch(url);
  } else {
    res = await fetch(url, { method: "POST", body });
  }

  const json = (await res.json()) as any;
  if (!res.ok || json.error) {
    const e = json.error ?? {};
    throw new Error(`Graph API ${method} ${path}: ${e.message ?? res.status} (code ${e.code ?? "?"})`);
  }
  return json as T;
}

/** Multipart POST, for uploading an image. */
async function upload<T>(path: string, fields: Record<string, string>, file: { name: string; data: Buffer }): Promise<T> {
  const form = new FormData();
  for (const [k, v] of Object.entries({ ...fields, access_token: config.pageToken })) form.set(k, v);
  form.set("source", new Blob([new Uint8Array(file.data)], { type: "image/png" }), file.name);
  const res = await fetch(`${BASE}/${path}`, { method: "POST", body: form });
  const json = (await res.json()) as any;
  if (!res.ok || json.error) {
    const e = json.error ?? {};
    throw new Error(`Graph API POST ${path}: ${e.message ?? res.status} (code ${e.code ?? "?"})`);
  }
  return json as T;
}

export interface FbComment {
  id: string;
  message?: string;
  created_time: string;
  from?: { id: string; name: string };
}

export const fb = {
  /** Sanity check: confirms the token works and belongs to the right Page. */
  me: () => graph<{ id: string; name: string }>("GET", "me", { fields: "id,name" }),

  publishPost: (message: string) =>
    graph<{ id: string }>("POST", `${config.pageId}/feed`, { message }),

  /** Publishes a photo post with the text as its caption. Comments go on `post_id`. */
  publishPhoto: async (message: string, png: Buffer) => {
    const r = await upload<{ id: string; post_id?: string }>(`${config.pageId}/photos`, { message }, { name: "card.png", data: png });
    return { id: r.post_id ?? r.id };
  },

  /** Publishes a 24-hour photo Story: upload the photo unpublished, then attach it as a Story. */
  publishStory: async (png: Buffer) => {
    const photo = await upload<{ id: string }>(`${config.pageId}/photos`, { published: "false" }, { name: "story.png", data: png });
    return graph<{ success: boolean; post_id?: string }>("POST", `${config.pageId}/photo_stories`, { photo_id: photo.id });
  },

  recentPosts: (limit: number) =>
    graph<{ data: { id: string; message?: string }[] }>("GET", `${config.pageId}/posts`, {
      fields: "id,message",
      limit: String(limit),
    }).then((r) => r.data),

  comments: (postId: string) =>
    graph<{ data: FbComment[] }>("GET", `${postId}/comments`, {
      fields: "id,message,created_time,from",
      filter: "stream", // includes replies, so we also see follow-ups
      order: "reverse_chronological",
      limit: "50",
    }).then((r) => r.data),

  reply: (commentOrPostId: string, message: string) =>
    graph<{ id: string }>("POST", `${commentOrPostId}/comments`, { message }),
};
