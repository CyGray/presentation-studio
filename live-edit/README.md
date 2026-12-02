# Live editing

The validated working deck is authoritative. Each per-slide transaction checks the slide version and saves a complete revision atomically. The running server broadcasts validated changes without requiring a frontend rebuild. Immutable snapshots remain available for recovery.

## Command line

Run from the repository root after setup.

```sh
node live-edit/cli.ts list
node live-edit/cli.ts get roadmap
node live-edit/cli.ts patch roadmap VERSION /path/to/changes.json
```

A changes file can contain fields such as `{"title":"Updated roadmap"}`. The expected version includes the slide, its note and referenced media. A stale version is rejected. Re-read the current slide and reconcile changes rather than overwriting another editor.

The CLI supports `list`, `get`, `patch`, `replace`, `apply`, `remove` and `add`. Use `get ID --notes` only in an authorized authoring environment. Add and remove require explicit editing scope. The authoring server validates the schema and all media references.

## MCP

Register the local stdio server using an absolute path to the checkout.

```json
{
  "mcpServers": {
    "presentation-studio-live": {
      "command": "node",
      "args": ["/path/to/presentation-studio/live-edit/mcp.ts"],
      "cwd": "/path/to/presentation-studio"
    }
  }
}
```

Set the runtime and working-deck environment variables consistently for the server and CLI. Treat this tool as privileged access to private presentation content. Do not expose it over an unauthenticated network.

Content edits use existing layouts. Renderer or CSS changes require a production build, browser validation and a controlled frontend release.
