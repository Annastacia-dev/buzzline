'use client';
// "Share invite" in the lobby: sends the game's join link (which fills in the PIN) and its QR code as a picture,
// so hosts don't have to screenshot the big screen. Uses the device's share menu where there is one; elsewhere it
// copies the link and offers the QR code as a download.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function ShareInvite({ link, title, pin }: { link: string; title: string; pin: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [png, setPng] = useState('');
  const spaced = `${pin.slice(0, 3)} ${pin.slice(3)}`;
  const text = `Join my quiz “${title}” on Buzzline! Game PIN ${spaced}. Tap the link to join from your phone:`;

  useEffect(() => {
    if (!link) return;
    QRCode.toDataURL(link, { width: 720, margin: 3, errorCorrectionLevel: 'M' }).then(setPng).catch(() => setPng(''));
  }, [link]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(`${text} ${link}`); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch {}
  };

  const share = async () => {
    if (!navigator.share) { setOpen(o => !o); void copy(); return; }
    try {
      const file = png ? new File([await (await fetch(png)).blob()], `buzzline-join-${pin}.png`, { type: 'image/png' }) : null;
      if (file && navigator.canShare?.({ files: [file] })) {
        // Apps that keep the picture often drop the url field, so the link rides in the text too.
        await navigator.share({ title, text: `${text} ${link}`, files: [file] });
      } else {
        await navigator.share({ title, text, url: link });
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') { setOpen(true); void copy(); }
    }
  };

  return (
    <div className="share-invite">
      <button type="button" className="btn light small" onClick={share} aria-expanded={open}>
        <span aria-hidden>↗</span> Share invite
      </button>
      {open && (
        <div className="share-invite-pop" role="dialog" aria-label="Share the invite">
          <p>{copied ? 'Invite link copied. Paste it in your group chat.' : 'Copy the link or save the QR code to send it.'}</p>
          <div className="share-invite-row">
            <button type="button" className="btn small" onClick={copy}>{copied ? 'Copied ✓' : 'Copy link'}</button>
            {png && <a className="btn light small" href={png} download={`buzzline-join-${pin}.png`}>Save QR code</a>}
            <button type="button" className="share-invite-x" aria-label="Close" onClick={() => setOpen(false)}>×</button>
          </div>
        </div>
      )}
    </div>
  );
}
