import { useEffect, useRef, useState } from "react";

// Quick page switcher (Ctrl/Cmd + K). It clicks the existing sidebar buttons,
// so App's navigation logic stays unchanged.
export default function CommandMenu() {
  const dialog = useRef(null);
  const [pages, setPages] = useState([]);
  const [query, setQuery] = useState("");
  const [signedIn, setSignedIn] = useState(false);

  const open = () => {
    const found = [...document.querySelectorAll(".nav-item")];
    if (!found.length || dialog.current.open) return;
    setPages(found.map((el) => ({ el, name: el.textContent.replace(/\d+$/, "").trim() })));
    setQuery("");
    dialog.current.showModal();
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      }
    };
    const check = () => setSignedIn(!!document.querySelector(".nav-item"));
    const observer = new MutationObserver(check);
    observer.observe(document.getElementById("root"), { childList: true, subtree: true });
    check();
    window.addEventListener("keydown", onKey);
    return () => {
      observer.disconnect();
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const matches = pages.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  const go = (page) => {
    dialog.current.close();
    page?.el.click();
  };

  return (
    <>
      {signedIn && <button className="jump-button" onClick={open}>Jump to…</button>}
      <dialog ref={dialog} className="jump-menu" aria-label="Jump to a page">
        <input
          autoFocus
          placeholder="Type a page name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && go(matches[0])}
        />
        {matches.map((p) => (
          <button key={p.name} onClick={() => go(p)}>{p.name}</button>
        ))}
      </dialog>
    </>
  );
}
