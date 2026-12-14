import { useEffect, useState } from "react";

const RULES = { youtube: ["YouTube", 5000, 100], instagram: ["Instagram", 2200, 125] };

export default function ComposerCheck({ file, previewUrl, caption, platforms, busy }) {
  const [info, setInfo] = useState(null);
  const isVideo = file?.type?.startsWith("video/");

  useEffect(() => {
    if (!busy) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const read = (e) => {
    const el = e.target;
    setInfo({ url: previewUrl, w: el.videoWidth || el.naturalWidth, h: el.videoHeight || el.naturalHeight, s: el.duration });
  };
  const meta = info?.url === previewUrl ? info : null;
  const tags = (caption.match(/#[\p{L}\p{N}_]+/gu) || []).length;

  return (
    <div className="composer-check">
      {busy && (
        <div role="status">
          <div className="busy-bar" />
          Publishing… keep this tab open.
        </div>
      )}
      {previewUrl && (isVideo
        ? <video hidden preload="metadata" src={previewUrl} onLoadedMetadata={read} />
        : <img hidden alt="" src={previewUrl} onLoad={read} />)}
      {meta && (
        <p>
          {meta.w} × {meta.h}, {meta.h > meta.w ? "vertical" : meta.h < meta.w ? "horizontal" : "square"}
          {isVideo && Number.isFinite(meta.s) && `, ${Math.round(meta.s)} seconds`}
        </p>
      )}
      {platforms.filter((id) => RULES[id]).map((id) => {
        const [name, max, shown] = RULES[id];
        return (
          <div className="platform-check" key={id}>
            <strong>{name}</strong>
            <span className={caption.length > max ? "over" : ""}>{caption.length}/{max}</span>
            {caption && <p>{caption.slice(0, shown)}{caption.length > shown && "… more"}</p>}
            {id === "instagram" && tags > 30 && <p className="over">Instagram allows up to 30 hashtags.</p>}
          </div>
        );
      })}
    </div>
  );
}
