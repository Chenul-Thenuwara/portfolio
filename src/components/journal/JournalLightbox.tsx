"use client";

import { useEffect, useCallback } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { JournalEntry } from "@/types/journal";
import { useLenis } from "@/components/providers/SmoothScrollProvider";

interface JournalLightboxProps {
  entry: JournalEntry | null;
  entries: JournalEntry[];
  onClose: () => void;
  onSelectIndex: (index: number) => void;
  currentIndex: number;
}

export default function JournalLightbox({
  entry,
  entries,
  onClose,
  onSelectIndex,
  currentIndex,
}: JournalLightboxProps) {
  const { getLenis } = useLenis();
  const totalCount = entries.length;

  const handleNext = useCallback(() => {
    if (totalCount === 0) return;
    onSelectIndex((currentIndex + 1) % totalCount);
  }, [currentIndex, totalCount, onSelectIndex]);

  const handlePrev = useCallback(() => {
    if (totalCount === 0) return;
    onSelectIndex((currentIndex - 1 + totalCount) % totalCount);
  }, [currentIndex, totalCount, onSelectIndex]);

  // Lock background scroll and pause Lenis when modal is open
  useEffect(() => {
    const lenis = getLenis();
    if (entry) {
      document.body.style.overflow = "hidden";
      if (lenis) lenis.stop();
    } else {
      document.body.style.overflow = "";
      if (lenis) lenis.start();
    }
    return () => {
      document.body.style.overflow = "";
      if (lenis) lenis.start();
    };
  }, [entry, getLenis]);

  // Keyboard navigation
  useEffect(() => {
    if (!entry) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") handleNext();
      if (e.key === "ArrowLeft") handlePrev();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [entry, onClose, handleNext, handlePrev]);

  return (
    <AnimatePresence>
      {entry && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-6 md:p-10 overflow-hidden"
          data-lenis-prevent="true"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[var(--modal-overlay)] backdrop-blur-sm"
            data-lenis-prevent="true"
          />

          {/* Architectural Modal Sheet */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-5xl h-auto max-h-[92dvh] sm:max-h-[90vh] bg-[var(--card-bg-solid)] border border-[var(--card-border)] rounded-lg shadow-2xl overflow-y-auto no-scrollbar z-10 text-foreground flex flex-col overscroll-contain"
            data-lenis-prevent="true"
            onWheel={(e) => e.stopPropagation()}
          >
            {/* Sticky Top Bar */}
            <div className="sticky top-0 z-30 flex items-center justify-between gap-2 px-4 sm:px-8 py-3.5 sm:py-4 bg-[var(--card-bg-solid)]/95 backdrop-blur-md border-b border-[var(--card-border)]">
              <div className="flex items-center gap-2 text-xs font-mono min-w-0 truncate">
                <span className="text-walnut-accent font-semibold shrink-0">
                  {String(currentIndex + 1).padStart(2, "0")} /{" "}
                  {String(totalCount).padStart(2, "0")}
                </span>
                <span className="text-foreground/30 shrink-0">/</span>
                <span className="text-foreground font-medium truncate">
                  {entry.category}
                </span>
                <span className="hidden md:inline text-foreground/30 shrink-0">
                  ·
                </span>
                <span className="hidden md:inline text-foreground/60 truncate">
                  {entry.location}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="hidden sm:flex items-center gap-1 mr-1">
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous dispatch"
                    className="w-7 h-7 rounded border border-[var(--card-border)] bg-[var(--card-bg)] hover:border-foreground/30 flex items-center justify-center text-foreground/70 hover:text-foreground transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next dispatch"
                    className="w-7 h-7 rounded border border-[var(--card-border)] bg-[var(--card-bg)] hover:border-foreground/30 flex items-center justify-center text-foreground/70 hover:text-foreground transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded border border-[var(--card-border)] hover:border-foreground/30 text-xs font-mono text-foreground/70 hover:text-foreground transition-colors cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <span className="hidden sm:inline">ESC</span>
                  <span className="sm:hidden">Close</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-4 sm:p-8 space-y-6 sm:space-y-8">
              {/* Photographic Stage */}
              <div className="relative aspect-[16/10] w-full rounded-md overflow-hidden border border-[var(--card-border)] bg-[#080807]">
                <Image
                  src={entry.imageUrl}
                  alt={entry.title}
                  fill
                  sizes="(max-width: 1024px) 100vw, 1024px"
                  className="object-cover"
                  priority
                  unoptimized
                />

                {/* Overlay Prev/Next Controls on Image */}
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous photograph"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md border border-white/15 bg-black/65 backdrop-blur-md text-white/80 hover:text-white hover:bg-black/85 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next photograph"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-md border border-white/15 bg-black/65 backdrop-blur-md text-white/80 hover:text-white hover:bg-black/85 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Filmstrip Sequence Selector */}
              {entries.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  {entries.map((item, idx) => {
                    const isActive = idx === currentIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectIndex(idx)}
                        className={`relative w-16 sm:w-20 aspect-[16/10] rounded overflow-hidden shrink-0 border transition-all cursor-pointer ${
                          isActive
                            ? "border-walnut-accent ring-1 ring-walnut-accent opacity-100"
                            : "border-[var(--card-border)] opacity-45 hover:opacity-80"
                        }`}
                      >
                        <Image
                          src={item.imageUrl}
                          alt={item.title}
                          fill
                          sizes="80px"
                          className="object-cover"
                          unoptimized
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Architectural Metadata & Narrative Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 pt-2 border-t border-[var(--card-border)]">
                {/* Left Column: Specifications (4 cols) */}
                <div className="lg:col-span-4 flex flex-col gap-3 text-xs font-mono">
                  <div className="py-2 border-b border-[var(--card-border)] flex items-center justify-between">
                    <span className="text-foreground/45 uppercase">Location</span>
                    <span className="text-foreground font-medium text-right">
                      {entry.location}
                    </span>
                  </div>
                  <div className="py-2 border-b border-[var(--card-border)] flex items-center justify-between">
                    <span className="text-foreground/45 uppercase">Date</span>
                    <span className="text-foreground/80 text-right">
                      {entry.date || "—"}
                    </span>
                  </div>
                  <div className="py-2 border-b border-[var(--card-border)] flex items-center justify-between">
                    <span className="text-foreground/45 uppercase">Category</span>
                    <span className="text-walnut-accent text-right">
                      {entry.category}
                    </span>
                  </div>
                </div>

                {/* Right Column: Title, Story & Highlights (8 cols) */}
                <div className="lg:col-span-8 flex flex-col justify-between gap-4">
                  <div>
                    <h2 className="text-xl sm:text-3xl font-bold text-foreground tracking-tight mb-3">
                      {entry.title}
                    </h2>
                    <p className="text-xs sm:text-base text-foreground/75 leading-relaxed">
                      {entry.caption}
                    </p>
                  </div>

                  {entry.highlights && entry.highlights.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-4 border-t border-[var(--card-border)]">
                      {entry.highlights.map((tag, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] font-mono px-2.5 py-0.5 rounded border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground/70"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
