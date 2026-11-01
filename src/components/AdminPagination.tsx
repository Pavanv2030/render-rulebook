import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AdminPagination({ label, page, total, busy = false, onChange }: { label: string; page: number; total: number; busy?: boolean; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / 50));
  return <nav aria-label={`${label} pagination`} className="flex flex-wrap items-center justify-between gap-3 py-3 px-4 border-t border-border">
    <span className="text-xs text-muted-foreground">{total} matching {label.toLowerCase()} · Page {page} of {pages}</span>
    <div className="flex gap-2">
      <Button size="icon" variant="outline" aria-label={`Previous ${label.toLowerCase()} page`} disabled={busy || page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft /></Button>
      <Button size="icon" variant="outline" aria-label={`Next ${label.toLowerCase()} page`} disabled={busy || page >= pages} onClick={() => onChange(page + 1)}><ChevronRight /></Button>
    </div>
  </nav>;
}