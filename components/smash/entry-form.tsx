"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { submitEntry } from "@/app/games/smash-or-pass/actions";
import { createClient } from "@/lib/supabase/client";

const photoExtensions = [".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"];
const videoExtensions = [".mp4", ".webm", ".mov", ".m4v"];
const maxPhotoBytes = 10 * 1024 * 1024;
const maxVideoBytes = 50 * 1024 * 1024;

function extensionFor(file: File) {
  const fromName = file.name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0];
  if (fromName) return fromName === ".mov" ? ".mov" : fromName;
  if (file.type === "image/png") return ".png";
  if (file.type === "image/webp") return ".webp";
  if (file.type === "video/webm") return ".webm";
  if (file.type === "video/quicktime") return ".mov";
  return ".mp4";
}

export function SmashEntryForm({ userId, seasonId }: { userId: string; seasonId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("mediaFile");
    const caption = String(data.get("caption") ?? "").trim();
    const link = String(data.get("mediaUrl") ?? "").trim();
    const linkType = String(data.get("mediaType") ?? "photo") as "photo" | "video";

    setBusy(true);
    setError("");
    setNotice("");
    try {
      let mediaUrl = link;
      let mediaType: "photo" | "video" = linkType;

      if (file instanceof File && file.size > 0) {
        const isPhoto = file.type.startsWith("image/");
        const isVideo = file.type.startsWith("video/");
        if (!isPhoto && !isVideo) throw new Error("Choose an image or video file");
        if (isPhoto && file.size > maxPhotoBytes) {
          throw new Error("Photos must be 10 MB or smaller");
        }
        if (isVideo && file.size > maxVideoBytes) {
          throw new Error("Videos must be 50 MB or smaller");
        }
        mediaType = isPhoto ? "photo" : "video";
        const extension = extensionFor(file);
        const allowed = isPhoto ? photoExtensions : videoExtensions;
        if (!allowed.includes(extension)) {
          throw new Error(isPhoto ? "Use a JPG, PNG, WebP, AVIF or GIF photo" : "Use an MP4, WebM or MOV video");
        }
        const path = `${userId}/${seasonId}/${crypto.randomUUID()}${extension}`;
        const supabase = createClient();
        const { error: uploadError } = await supabase.storage
          .from("smash-media")
          .upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) {
          throw new Error(
            `Could not upload your media (${uploadError.message}). Check the smash-media storage bucket has been created.`,
          );
        }
        mediaUrl = supabase.storage.from("smash-media").getPublicUrl(path).data.publicUrl;
      }

      if (!mediaUrl) {
        throw new Error("Upload a photo or video, or paste a direct https link to one");
      }

      await submitEntry({ media_url: mediaUrl, media_type: mediaType, caption });
      formRef.current?.reset();
      setNotice("Your entry is in the arena. The Chamber will judge it — no peeking at your own card.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not submit your entry");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="announcement-form smash-entry-form" onSubmit={onSubmit} ref={formRef}>
      <label>
        Photo or video file
        <input accept="image/*,video/*" name="mediaFile" type="file" />
      </label>
      <p className="muted">…or paste a direct https link instead. Photos up to 10 MB, videos up to 50 MB.</p>
      <label>
        Media link
        <input
          name="mediaUrl"
          placeholder="https://…/photo.jpg"
          inputMode="url"
          autoComplete="off"
        />
      </label>
      <label>
        Media type for the link
        <select name="mediaType" defaultValue="photo">
          <option value="photo">Photo</option>
          <option value="video">Video</option>
        </select>
      </label>
      <label>
        Caption <span className="muted">(optional)</span>
        <input maxLength={240} name="caption" placeholder="A few words for the Chamber" />
      </label>
      <button className="button" disabled={busy} type="submit">
        {busy ? "Entering the arena…" : "Enter this round"}
      </button>
      {notice && <div className="form-success" role="status">{notice}</div>}
      {error && <div className="smash-error" role="alert">{error}</div>}
    </form>
  );
}
