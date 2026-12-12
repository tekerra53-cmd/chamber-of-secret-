"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { publishSmashEntry } from "@/app/admin/actions";
import { createClient } from "@/lib/supabase/client";

const photoTypes: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "image/gif": ".gif",
};

const videoTypes: Record<string, string> = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/x-m4v": ".m4v",
};

const maxPhotoBytes = 10 * 1024 * 1024;
const maxVideoBytes = 50 * 1024 * 1024;

function mediaDetails(file: File) {
  const photoExtension = photoTypes[file.type];
  if (photoExtension) {
    if (file.size > maxPhotoBytes) throw new Error("Photos must be 10 MB or smaller");
    return { type: "photo" as const, extension: photoExtension };
  }
  const videoExtension = videoTypes[file.type];
  if (videoExtension) {
    if (file.size > maxVideoBytes) throw new Error("Videos must be 50 MB or smaller");
    return { type: "video" as const, extension: videoExtension };
  }
  throw new Error("Choose a JPG, PNG, WebP, AVIF, GIF, MP4, WebM, or MOV file");
}

export function SmashAdminUploadForm({
  userId,
  seasonId,
}: {
  userId: string;
  seasonId: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [preview, setPreview] = useState<{ url: string; type: "photo" | "video" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    setError("");
    setNotice("");
    const file = event.currentTarget.files?.[0];
    if (!file) {
      setPreview(null);
      return;
    }

    try {
      const details = mediaDetails(file);
      setPreview({ url: URL.createObjectURL(file), type: details.type });
    } catch (caught) {
      setPreview(null);
      setError(caught instanceof Error ? caught.message : "Unsupported media file");
      event.currentTarget.value = "";
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const file = new FormData(form).get("media");
    if (!(file instanceof File) || file.size === 0) {
      setError("Choose a photo or video to add to the gallery");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    let path = "";
    const supabase = createClient();
    try {
      const { type, extension } = mediaDetails(file);
      path = `${userId}/${seasonId}/${crypto.randomUUID()}${extension}`;
      const { error: uploadError } = await supabase.storage
        .from("smash-media")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) {
        throw new Error(`Could not upload the media: ${uploadError.message}`);
      }

      const caption = String(new FormData(form).get("caption") ?? "").trim();
      await publishSmashEntry({ path, mediaType: type, caption });
      form.reset();
      setPreview(null);
      setNotice("The media is now in the gallery.");
      router.refresh();
    } catch (caught) {
      if (path) {
        const { error: cleanupError } = await supabase.storage
          .from("smash-media")
          .remove([path]);
        if (cleanupError) console.error("Could not clean up failed Smash upload", cleanupError.message);
      }
      setError(caught instanceof Error ? caught.message : "Could not publish the media");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="smash-admin-upload" onSubmit={onSubmit} ref={formRef}>
      <div className="smash-admin-upload-copy">
        <span className="eyebrow">Council upload</span>
        <h3>Add a featured card</h3>
        <p className="muted">
          Only administrators can add gallery media. Photos up to 10 MB; videos up to 50 MB.
        </p>
      </div>
      <div className="smash-admin-upload-controls">
        <label className="smash-file-picker">
          <span>Choose photo or video</span>
          <input
            accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm,video/quicktime,video/x-m4v"
            name="media"
            onChange={onFileChange}
            required
            type="file"
          />
        </label>
        <label className="smash-caption-field">
          Caption <span className="muted">(optional)</span>
          <input maxLength={240} name="caption" placeholder="Add context for this card" />
        </label>
        <button className="button" disabled={busy} type="submit">
          {busy ? "Uploading…" : "Publish card"}
        </button>
      </div>
      {preview && (
        <div className="smash-upload-preview" aria-label="Media preview">
          {preview.type === "video" ? (
            <video controls playsInline src={preview.url} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="Preview of the selected Smash or Pass photo" src={preview.url} />
          )}
        </div>
      )}
      {notice && <div className="form-success" role="status">{notice}</div>}
      {error && <div className="smash-error" role="alert">{error}</div>}
    </form>
  );
}
