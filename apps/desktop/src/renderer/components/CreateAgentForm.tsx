import { useEffect, useState } from "react";
import type { ProviderId } from "../../shared/contracts";

interface CreateAgentFormProps {
  defaultCwd: string;
  onCreate: (input: { providerId: ProviderId; name: string; cwd: string }) => Promise<void>;
}

export function CreateAgentForm({ defaultCwd, onCreate }: CreateAgentFormProps): JSX.Element {
  const [providerId, setProviderId] = useState<ProviderId>("codex");
  const [name, setName] = useState("codex-agent");
  const [cwd, setCwd] = useState(defaultCwd);

  const onProviderChange = (nextProvider: ProviderId): void => {
    setProviderId(nextProvider);
    setName(`${nextProvider}-agent`);
  };

  useEffect(() => {
    setCwd(defaultCwd);
  }, [defaultCwd]);

  return (
    <form
      className="create-agent-form"
      data-testid="create-agent-form"
      onSubmit={(event) => {
        event.preventDefault();
        void onCreate({ providerId, name: name.trim() || `${providerId}-agent`, cwd: cwd.trim() || defaultCwd });
      }}
    >
      <select
        data-testid="create-agent-provider"
        value={providerId}
        onChange={(event) => onProviderChange(event.target.value as ProviderId)}
      >
        <option value="codex">codex</option>
        <option value="claude">claude</option>
        <option value="opencode">opencode</option>
      </select>
      <input
        data-testid="create-agent-name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="agent name"
      />
      <input data-testid="create-agent-cwd" value={cwd} onChange={(event) => setCwd(event.target.value)} placeholder="cwd" />
      <button data-testid="create-agent-submit" type="submit">
        Create agent
      </button>
    </form>
  );
}
