'use client';
// In-app alert dialog, replacing the browser's confirm()/alert() boxes.
// Built on <dialog> + showModal(): focus is trapped inside, Escape cancels, the page behind is inert.
import { useCallback, useEffect, useId, useRef, useState } from 'react';

export interface AskOptions {
  title: string;
  message?: string;
  /** Label of the main button. */
  confirm?: string;
  /** Label of the dismiss button. Pass null for a single-button notice. */
  cancel?: string | null;
  /** Main action destroys something: red button, and focus starts on Cancel. */
  danger?: boolean;
  /** Asks for a line of text (with askText): the field's label, starting value and length limit. */
  input?: { label: string; value?: string; placeholder?: string; maxLength?: number };
}

type Pending = AskOptions & { resolve: (ok: boolean, text?: string) => void };

/**
 * `const [dialog, ask, askText] = useAlertDialog();` then render `{dialog}` and `if (await ask({...})) ...`.
 * `ask` resolves true for the main button, false for cancel, Escape, or a click on the backdrop. `askText` (with
 * `input`) resolves the trimmed text typed, or null if cancelled.
 */
export function useAlertDialog() {
  const [pending, setPending] = useState<Pending | null>(null);
  const ask = useCallback((o: AskOptions) => new Promise<boolean>(resolve => setPending({ ...o, resolve })), []);
  const askText = useCallback((o: AskOptions & { input: NonNullable<AskOptions['input']> }) =>
    new Promise<string | null>(resolve => setPending({ ...o, resolve: (ok, text) => resolve(ok && text ? text : null) })), []);
  const close = useCallback((ok: boolean, text?: string) => {
    setPending(p => { p?.resolve(ok, text); return null; });
  }, []);
  const dialog = pending ? <AlertDialog {...pending} onClose={close} /> : null;
  return [dialog, ask, askText] as const;
}

function AlertDialog({ title, message, confirm = 'OK', cancel = 'Cancel', danger, input, onClose }: AskOptions & { onClose: (ok: boolean, text?: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const safe = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(input?.value ?? '');
  const id = useId();

  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    // Start on the button that does no harm.
    if (field.current) { field.current.focus(); field.current.select(); }
    else (danger && cancel !== null ? safe.current : main.current)?.focus();
    return () => d.close();
  }, [danger, cancel]);

  return (
    <dialog ref={ref} className="alert-dialog" role="alertdialog" aria-modal="true"
      aria-labelledby={`${id}-t`} aria-describedby={message ? `${id}-m` : undefined}
      onCancel={e => { e.preventDefault(); onClose(false); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(false); }}>
      <div className="alert-body">
        <h2 id={`${id}-t`}>{title}</h2>
        {message && <p id={`${id}-m`}>{message}</p>}
        <form onSubmit={e => { e.preventDefault(); if (!input || text.trim()) onClose(true, text.trim()); }}>
          {input && (
            <label className="alert-input">
              <span>{input.label}</span>
              <input ref={field} className="field" value={text} onChange={e => setText(e.target.value)}
                placeholder={input.placeholder} maxLength={input.maxLength} autoComplete="off" />
            </label>
          )}
          <div className="alert-actions">
            {cancel !== null && <button ref={safe} type="button" className="btn light" onClick={() => onClose(false)}>{cancel}</button>}
            <button ref={main} type="submit" className={`btn ${danger ? 'danger-solid' : ''}`} disabled={!!input && !text.trim()}>{confirm}</button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
