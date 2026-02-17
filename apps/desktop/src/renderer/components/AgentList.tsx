import type { Agent } from "../../shared/contracts";

interface AgentListProps {
  agents: Agent[];
  selectedAgentId: string | undefined;
  onSelect: (agentId: string) => void;
}

export function AgentList({ agents, selectedAgentId, onSelect }: AgentListProps): JSX.Element {
  if (agents.length === 0) {
    return <p className="muted">No agents yet. Create one to begin.</p>;
  }

  return (
    <table className="agent-table" data-testid="agent-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>Provider</th>
          <th>Status</th>
          <th>Pane</th>
        </tr>
      </thead>
      <tbody>
        {agents.map((agent) => {
          const paneTarget = agent.paneRef
            ? `${agent.paneRef.session}:${agent.paneRef.window}.${agent.paneRef.pane}`
            : "-";
          const isSelected = selectedAgentId === agent.id;

          return (
            <tr
              key={agent.id}
              data-testid={`agent-row-${agent.id}`}
              className={isSelected ? "selected" : ""}
              onClick={() => onSelect(agent.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  onSelect(agent.id);
                }
              }}
            >
              <td>{agent.name}</td>
              <td>{agent.providerId}</td>
              <td>{agent.status}</td>
              <td><code>{paneTarget}</code></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
