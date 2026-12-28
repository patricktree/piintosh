# Glossary

- **Machine:** a unique publisher label, normally one Pi Roam server, not a remote execution host.
- **Report:** one complete current observation, replacing the previous one with the same label.
- **Heartbeat:** a fresh report even if the state did not change.
- **Hub:** the process holding the latest observations and serving the automatic desk and Classic view.
- **Session:** one working Pi Roam workspace, including when only its helpers are working.
- **Helper:** a subagent working under a session, not a separate session.
- **Offline:** no report for 45 seconds, or the browser lost the feed. Distinct from an explicit sleeping state.
