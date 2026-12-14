import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { apiFetch } from "./api";

const SOURCES = {
  profile: ["accounts/profile/", "Profile"],
  settings: ["settings/", "Preferences"],
  scheduled: ["scheduled/", "Scheduled posts and drafts"],
  youtube: ["youtube/status/", "YouTube channels"],
  instagram: ["instagram/status/", "Instagram accounts"],
};

export default function YourData() {
  const [data, setData] = useState(null);

  useEffect(() => {
    Promise.all(
      Object.entries(SOURCES).map(async ([key, [url]]) => {
        try {
          const res = await apiFetch(url);
          return [key, res.ok ? await res.json() : null];
        } catch {
          return [key, null];
        }
      })
    ).then((entries) => setData(Object.fromEntries(entries)));
  }, []);

  const download = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "socialflow-data.json";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="your-data">
      <h3>Your data</h3>
      {!data && <p>Loading your data…</p>}
      {data &&
        Object.entries(SOURCES).map(([key, [, label]]) => (
          <div className="your-data-row" key={key}>
            <span>{label}</span>
            <strong>
              {data[key] === null ? "Couldn’t load" : Array.isArray(data[key]) ? data[key].length : "Saved"}
            </strong>
          </div>
        ))}
      <button className="primary-button" onClick={download} disabled={!data}>
        <Download size={16} /> Download my data
      </button>
    </div>
  );
}
