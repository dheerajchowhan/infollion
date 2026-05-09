import { useState } from "react";

interface Props {
  shareToken: string;
  onClose: () => void;
}

export function ShareDialog({ shareToken, onClose }: Props) {
  const url = `${window.location.origin}/s/${shareToken}`;
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h2>Share this sheet</h2>
        <p>Anyone with this link can view and edit the sheet.</p>
        <div className="dialog__row">
          <input className="dialog__input" value={url} readOnly />
          <button onClick={copy}>{copied ? "Copied!" : "Copy"}</button>
        </div>
        <div className="dialog__actions">
          <button onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
