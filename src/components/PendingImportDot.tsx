import { FilePlus2 } from "lucide-react";

export default function PendingImportDot({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={(event) => { event.stopPropagation(); onOpen(); }}
      aria-label="Lançamentos pendentes"
      title="Lançamentos pendentes"
      className="inline-flex shrink-0 rounded text-zinc-400 transition hover:text-purple-200 focus-visible:outline-2 focus-visible:outline-purple-400"
    >
      <FilePlus2 size={15} aria-hidden="true" />
    </button>
  );
}
