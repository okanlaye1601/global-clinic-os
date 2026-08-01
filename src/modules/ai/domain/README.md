# AI-0 Foundation

This module contains the technical foundation for the AI Clinical Copilot.

Rules:
- Core modules must keep working with AI disabled.
- Core modules must not call providers directly.
- All AI requests go through the AI Orchestrator.
- Providers are accessed through Provider Adapter contracts.
- AI output is always a suggestion until explicit human approval.
- No chain-of-thought, API keys, or unnecessary clinical data are stored.
- AI-0 only enables MockProvider for deterministic local tests.
