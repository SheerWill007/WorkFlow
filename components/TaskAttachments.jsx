"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, ImageIcon, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { useFetch } from "@/lib/use-fetch";

function size(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Files attached to a task: list, upload (up to 10 MB) and remove. */
export default function TaskAttachments({ taskId, userId, userRole }) {
  const { data, error, loading, reload } = useFetch(taskId ? `/api/tasks/${taskId}/attachments` : null);
  const [uploading, setUploading] = useState(false);
  const input = useRef(null);
  const canUpload = !["FINANCE", "SALES"].includes(userRole);

  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(`/api/tasks/${taskId}/attachments`, { method: "POST", body });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || "Upload failed");
      toast.success(`${file.name} attached`);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async (a) => {
    if (!confirm(`Remove ${a.filename}?`)) return;
    const res = await fetch(`/api/tasks/${taskId}/attachments/${a.id}`, { method: "DELETE" });
    const out = await res.json();
    if (!res.ok) return toast.error(out.error || "Could not remove the file");
    toast.success("File removed");
    reload();
  };

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <Paperclip className="h-4 w-4" /> Files {data ? <span className="text-muted-foreground">({data.length})</span> : null}
        </h3>
        {canUpload && (
          <>
            <input ref={input} type="file" className="sr-only" aria-label="Choose a file to attach" onChange={(e) => upload(e.target.files?.[0])} />
            <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => input.current?.click()}>
              {uploading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Upload className="mr-1 h-4 w-4" />}
              Attach file
            </Button>
          </>
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {loading && !data && <p className="text-sm text-muted-foreground">Loading files…</p>}
      {data && data.length === 0 && <p className="text-sm text-muted-foreground">No files yet.</p>}
      {data && data.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {data.map((a) => {
            const Icon = a.mimeType?.startsWith("image/") ? ImageIcon : FileText;
            const canRemove = userRole === "ADMIN" || userRole === "PROJECT_MANAGER" || a.uploadedBy?.id === userId;
            return (
              <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <a href={a.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate hover:text-brand hover:underline">
                  {a.filename}
                </a>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                  {size(a.size)} · {a.uploadedBy?.name ?? "—"} · {formatDate(a.createdAt)}
                </span>
                {canRemove && (
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${a.filename}`} onClick={() => remove(a)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
