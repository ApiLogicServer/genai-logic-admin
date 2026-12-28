import { createRoot } from "react-dom/client";
import { loadAdminConfig, NoSuchApp } from "./config/adminYaml";
import { createAuth } from "./data/auth";
import { App } from "./app/App";

const root = createRoot(document.getElementById("root")!);

const Problem = ({ error }: { error: any }) => (
  <div role="alert" style={{ font: "16px/1.5 system-ui", maxWidth: 720, margin: "10vh auto", padding: 24 }}>
    <h1 style={{ fontSize: 22 }}>The Admin App could not start</h1>
    <pre style={{ whiteSpace: "pre-wrap", background: "#f6f6f6", padding: 16, borderRadius: 8 }}>{String(error?.message ?? error)}</pre>
    {error?.name === "YAMLException" && <p>Fix <code>ui/admin/admin.yaml</code> and reload. If the line is a <code>show_when</code>,
      put quotes around the whole expression: <code>show_when: '...'</code></p>}
    {error instanceof NoSuchApp && error.apps.length > 0 && <><p>This project's apps:</p>
      <ul>{error.apps.map((each) => <li key={each}><a href={`/admin/${encodeURIComponent(each)}`}>{each}</a></li>)}</ul></>}
  </div>
);

try {
  const config = await loadAdminConfig();
  root.render(<App config={config} auth={await createAuth(config)} />);
} catch (error) {
  console.error(error);
  root.render(<Problem error={error} />);
}
