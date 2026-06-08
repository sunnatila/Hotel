import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  deletePhoto,
  fetchPhotos,
  type MaintPhotoKind,
  type MaintenancePhoto,
  uploadPhotos,
} from "@/api/maintenance";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function explain(err: unknown, fallback: string): string {
  const e = err as {
    response?: { data?: { detail?: unknown } };
    message?: string;
  };
  const detail = e?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  return e?.message ?? fallback;
}

interface PhotoListProps {
  requestId: string;
  kind: MaintPhotoKind;
  /** Hide the upload control (e.g. when the request is already resolved). */
  readOnly?: boolean;
}

export function photoQueryKey(requestId: string, kind: MaintPhotoKind) {
  return ["maintenance", "photos", requestId, kind] as const;
}

/** One section (before OR after) — gallery + upload + delete. */
export function RequestPhotosSection({
  requestId,
  kind,
  readOnly = false,
}: PhotoListProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: photos = [], isLoading } = useQuery({
    queryKey: photoQueryKey(requestId, kind),
    queryFn: () => fetchPhotos(requestId, kind),
    // Presigned URLs expire — refetch periodically so the gallery
    // doesn't 403 mid-shift.
    refetchInterval: 30 * 60 * 1000,
    staleTime: 25 * 60 * 1000,
  });

  const uploadMut = useMutation({
    mutationFn: (files: File[]) => uploadPhotos(requestId, kind, files),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: photoQueryKey(requestId, kind),
      });
      toast.success(
        t("pages.maintenance.photos.uploaded", "Photo uploaded."),
      );
    },
    onError: (err) => {
      toast.error(
        explain(err, t("pages.maintenance.photos.uploadFailed", "Upload failed.")),
      );
    },
  });

  const deleteMut = useMutation({
    mutationFn: (photoId: string) => deletePhoto(requestId, photoId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: photoQueryKey(requestId, kind),
      });
    },
    onError: (err) => {
      toast.error(
        explain(err, t("pages.maintenance.photos.deleteFailed", "Delete failed.")),
      );
    },
  });

  function handleFiles(filesList: FileList | null) {
    if (!filesList || filesList.length === 0) return;
    uploadMut.mutate(Array.from(filesList));
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  const heading =
    kind === "before"
      ? t("pages.maintenance.photos.before", "Before (broken state)")
      : t("pages.maintenance.photos.after", "After (completed work)");

  const hint =
    kind === "before"
      ? t(
          "pages.maintenance.photos.beforeHint",
          "Upload before starting work.",
        )
      : t(
          "pages.maintenance.photos.afterHint",
          "Required before marking the request as resolved.",
        );

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {heading}
        </p>
        {!readOnly && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              hidden
              onChange={(e) => handleFiles(e.target.files)}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={uploadMut.isPending}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadMut.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              {t("pages.maintenance.photos.add", "Add photo")}
            </Button>
          </>
        )}
      </div>
      {!readOnly && (
        <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
      )}

      <div className="mt-2 grid grid-cols-3 gap-2">
        {isLoading && photos.length === 0 ? (
          <p className="col-span-3 text-xs italic text-muted-foreground">
            {t("common.loading", "Loading…")}
          </p>
        ) : photos.length === 0 ? (
          <p className="col-span-3 text-xs italic text-muted-foreground">
            {t("pages.maintenance.photos.empty", "No photos yet.")}
          </p>
        ) : (
          photos.map((p: MaintenancePhoto) => (
            <PhotoThumbnail
              key={p.id}
              photo={p}
              readOnly={readOnly}
              deleting={deleteMut.isPending && deleteMut.variables === p.id}
              onDelete={() => deleteMut.mutate(p.id)}
            />
          ))
        )}
      </div>
    </section>
  );
}

interface ThumbnailProps {
  photo: MaintenancePhoto;
  readOnly: boolean;
  deleting: boolean;
  onDelete: () => void;
}

function PhotoThumbnail({
  photo,
  readOnly,
  deleting,
  onDelete,
}: ThumbnailProps) {
  return (
    <a
      href={photo.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "group relative block aspect-square overflow-hidden rounded-md border bg-muted/30",
        deleting && "opacity-50",
      )}
    >
      <img
        src={photo.url}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover"
      />
      {!readOnly && (
        <button
          type="button"
          aria-label="Delete photo"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDelete();
          }}
          className="absolute right-1 top-1 hidden rounded-full bg-background/90 p-1 text-destructive shadow group-hover:block"
        >
          {deleting ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Trash2 className="h-3 w-3" />
          )}
        </button>
      )}
    </a>
  );
}
