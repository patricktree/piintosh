# 0001: Independent hub and native publisher

Accepted. The display must keep working when one Pi restarts. A native publisher uses the Pi session selection API; the standalone hub knows only a version-independent report. Use MCP to admit non-Pi sources and SSE for one-way snapshots. Keep the hub in memory: a restart costs at most one healthy heartbeat interval. No activity history or user credentials are stored. Rely on tailnet grants, not app authentication. A publisher label is not a verified identity.
