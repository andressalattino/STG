import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { Comment } from "@/types";

const commentsPerPage = 2;
const rotationIntervalMs = 15_000;
const controlClassName =
  "inline-flex h-11 w-11 items-center justify-center rounded-md border border-line bg-surface text-foreground shadow-sm transition-colors hover:bg-stg-yellow hover:text-ink";

export function CommentsCarousel({
  comments,
  children,
}: {
  comments: Comment[];
  children: ReactNode;
}) {
  const [page, setPage] = useState(0);
  const [rotationEnabled, setRotationEnabled] = useState(true);
  const [hovered, setHovered] = useState(false);
  const pageCount = Math.ceil(comments.length / commentsPerPage);
  const hasMultiplePages = pageCount > 1;
  const activePage = Math.min(page, Math.max(0, pageCount - 1));
  const isRotating = hasMultiplePages && rotationEnabled && !hovered;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const respectMotionPreference = () => {
      if (preference.matches) setRotationEnabled(false);
    };
    respectMotionPreference();
    preference.addEventListener("change", respectMotionPreference);
    return () =>
      preference.removeEventListener("change", respectMotionPreference);
  }, []);

  useEffect(() => {
    if (!isRotating) return;
    const timer = window.setTimeout(() => {
      setPage((activePage + 1) % pageCount);
    }, rotationIntervalMs);
    return () => window.clearTimeout(timer);
  }, [activePage, isRotating, pageCount]);

  if (pageCount === 0) return <div className="grid gap-3">{children}</div>;

  return (
    <section
      aria-label="Comentarios de pasajeros"
      aria-roledescription={hasMultiplePages ? "carrusel" : undefined}
      className="row-span-2 grid min-w-0 grid-rows-subgrid"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setHovered(false);
      }}
      onFocus={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget) &&
          event.target.matches(":focus-visible")
        ) {
          setRotationEnabled(false);
        }
      }}
    >
      <div className="grid gap-3">
        {hasMultiplePages && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span
              aria-live={isRotating ? "off" : "polite"}
              aria-atomic="true"
              className="mr-auto text-sm font-semibold tabular-nums text-muted"
            >
              {activePage + 1} de {pageCount}
            </span>
            <button
              type="button"
              aria-label={
                rotationEnabled
                  ? "Pausar avance automático"
                  : "Reanudar avance automático"
              }
              onClick={() => setRotationEnabled((enabled) => !enabled)}
              className={controlClassName}
            >
              {rotationEnabled ? (
                <Pause size={20} aria-hidden="true" />
              ) : (
                <Play size={20} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              aria-label="Grupo de comentarios anterior"
              onClick={() => setPage((activePage - 1 + pageCount) % pageCount)}
              className={controlClassName}
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Grupo de comentarios siguiente"
              onClick={() => setPage((activePage + 1) % pageCount)}
              className={controlClassName}
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </div>
        )}
        {children}
      </div>

      {/* Keep the pause control first for assistive technology and stack pages at a stable height. */}
      <div className="order-first grid">
        {Array.from({ length: pageCount }, (_, pageIndex) => {
          const start = pageIndex * commentsPerPage;
          const isActive = pageIndex === activePage;
          return (
            <div
              key={start}
              aria-hidden={!isActive}
              className={`col-start-1 row-start-1 grid min-w-0 gap-4${isActive ? "" : " invisible"}`}
            >
              {comments
                .slice(start, start + commentsPerPage)
                .map((comment, index) => (
                  <article
                    key={comment.id ?? start + index}
                    className="flex min-w-0 flex-col justify-center break-words rounded-lg border border-line bg-surface p-5 shadow-sm sm:p-6"
                  >
                    <p className="text-xs font-black uppercase tracking-[0.14em] text-stg-blue">
                      {comment.trip}
                    </p>
                    <p className="mt-2 text-base leading-7 text-muted">
                      "{comment.text}"
                    </p>
                    <p className="mt-2 text-base font-bold text-foreground">
                      {comment.name}
                    </p>
                  </article>
                ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
