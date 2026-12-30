import { useState } from "react";
import { api } from "../api";
import { invalidate } from "../data";
import { removeSet, renameSet, type SetRef } from "../store";
import { Icon } from "./Icon";
import { Modal, useToast } from "./ui";

/** Rename (server + local) and remove-from-library dialogs, shared by the library and set pages. */
export function useSetDialogs() {
  const [dialog, setDialog] = useState<{ kind: "rename" | "remove"; set: SetRef } | null>(null);
  return {
    rename: (set: SetRef) => setDialog({ kind: "rename", set }),
    remove: (set: SetRef) => setDialog({ kind: "remove", set }),
    node: dialog && (
      <>
        {dialog.kind === "rename" && <RenameDialog set={dialog.set} onClose={() => setDialog(null)} />}
        {dialog.kind === "remove" && <RemoveDialog set={dialog.set} onClose={() => setDialog(null)} />}
      </>
    ),
  };
}

function RenameDialog({ set, onClose }: { set: SetRef; onClose: () => void }) {
  const [name, setName] = useState(set.name);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const toast = useToast();
  const save = async () => {
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    try {
      await api.renameWorkspace(set.token, n);
      renameSet(set.id, n);
      invalidate(set.id);
      toast("Renamed");
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal title="Rename set" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <input className="field plain" style={{ marginTop: 14 }} autoFocus maxLength={100} value={name} onChange={(e) => setName(e.target.value)} aria-label="Set name" />
        {err && <div className="err">{err}</div>}
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy || !name.trim()}>Save</button>
        </div>
      </form>
    </Modal>
  );
}

function RemoveDialog({ set, onClose }: { set: SetRef; onClose: () => void }) {
  const toast = useToast();
  return (
    <Modal title="Remove from library?" onClose={onClose}>
      <p>
        “{set.name}” will disappear from this browser. The server has no delete endpoint yet, so the material stays
        stored there but you can't open it again.
      </p>
      <div className="actions">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn danger" onClick={() => { removeSet(set.id); invalidate(set.id); toast("Removed from your library"); onClose(); }}>
          <Icon name="trash" size={18} /> Remove
        </button>
      </div>
    </Modal>
  );
}
