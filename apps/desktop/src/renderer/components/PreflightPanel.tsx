import type { PreflightReport } from "../../shared/contracts";

interface PreflightPanelProps {
  report: PreflightReport | undefined;
  onInstall: (id: string) => Promise<void>;
}

export function PreflightPanel({ report, onInstall }: PreflightPanelProps): JSX.Element {
  if (!report) {
    return <div className="panel">Run preflight to detect missing dependencies.</div>;
  }

  return (
    <div className="panel">
      <h2>Dependencies</h2>
      <p>{report.ok ? "All dependencies look ready." : "Some dependencies are missing."}</p>
      <ul className="dependency-list">
        {report.dependencies.map((dep) => (
          <li key={dep.id} className={dep.installed ? "ok" : "missing"}>
            <span>
              <strong>{dep.id}</strong> {dep.installed ? "installed" : "missing"}
            </span>
            <span>{dep.version ?? dep.error ?? ""}</span>
            {!dep.installed && dep.installCommand ? (
              <button type="button" onClick={() => onInstall(dep.id)}>
                Install
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
