"use client";
// Settings: sound on/off and reduce motion. Uses the browser's <dialog> in modal mode,
// which keeps keyboard focus inside it and closes on Escape (game-ui-ux: focus stays in modals).

import { useEffect, useRef } from "react";
import type { Settings } from "@/lib/save";

type Props = { open: boolean; settings: Settings; onChange: (s: Settings) => void; onClose: () => void };

export default function SettingsSheet({ open, settings, onChange, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  // Open and close the native dialog to match the `open` prop.
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="m-auto mb-0 w-full max-w-[430px] rounded-t-3xl bg-neutral-900 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white backdrop:bg-black/40"
    >
      <h2 className="text-2xl font-black">Settings</h2>
      <div className="mt-4 space-y-2">
        <Toggle label="Sound" detail="Coins, swipes and the timer tick" on={!settings.muted} onToggle={() => onChange({ ...settings, muted: !settings.muted })} />
        <Toggle
          label="Reduce motion"
          detail="No screen shake; softer flashes"
          on={settings.reduceMotion}
          onToggle={() => onChange({ ...settings, reduceMotion: !settings.reduceMotion })}
        />
        <Toggle
          label="Relaxed mode"
          detail="No timer on cards: take your time to decide"
          on={settings.relaxed}
          onToggle={() => onChange({ ...settings, relaxed: !settings.relaxed })}
        />
      </div>
      <button autoFocus onClick={onClose} className="mt-6 h-14 w-full rounded-2xl bg-lime-300 text-lg font-bold text-neutral-950">
        Done
      </button>
    </dialog>
  );
}

function Toggle({ label, detail, on, onToggle }: { label: string; detail: string; on: boolean; onToggle: () => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={onToggle} className="flex min-h-14 w-full items-center justify-between rounded-xl bg-neutral-800 p-3 text-left">
      <span>
        <span className="block font-bold">{label}</span>
        <span className="block text-sm text-neutral-400">{detail}</span>
      </span>
      {/* On/off is shown by position AND text, not colour alone. */}
      <span className={`flex h-8 w-14 items-center rounded-full p-1 ${on ? "justify-end bg-lime-300" : "justify-start bg-neutral-400"}`}>
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-neutral-900 text-[10px] font-bold">{on ? "ON" : "OFF"}</span>
      </span>
    </button>
  );
}
