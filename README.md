<img src="docs/rowhouse-icon.png" width="96" alt="">

# Rowhouse

A fast, compact, open-source database client for macOS, Windows and Linux. One window for Postgres, MySQL, SQLite and 20+ more — with an AI copilot and a read-only **MCP server** built in, so Claude and other assistants can explore your data through the same connections you already use.

Built with Tauri 2 (Rust engine, React UI) — a small native download over a Rust core, not an Electron shell. The UI is compact, keyboard-first, and quick enough to disappear.

![Rowhouse](docs/app-light.jpg)

## Highlights

- **Cross-database queries** — attach saved Postgres / MySQL / SQLite connections and CSV / Parquet / JSON files to an embedded DuckDB and join across them in one query (read-only).
- **Preview before you commit** — an UPDATE / DELETE runs in a rolled-back transaction so you see every row as before → after; it commits only if exactly the previewed number of rows change.
- **Changes since last run** — re-run a query and see rows added, removed or changed. Scheduled queries keep their diff too.
- **Notebooks** — SQL + Markdown cells with tables and charts on one connection, shared parameters, saved and synced.
- **Mask personal data** — emails, phones, cards, IDs, secrets masked in the grid, exports and MCP results; on by default for production.
- **Schema timeline** — a snapshot on every schema change, with the migration SQL between any two points.
- **AI copilot & MCP** — ask for SQL, fix errors, explain queries with your own model; the same connections are exposed read-only to Claude and other assistants.

## Features

**Connect** — keychain-stored passwords, SSH tunnels and TLS (up to verify-full / mTLS), connection URLs, import from DBeaver / TablePlus / Navicat, and a start screen that groups connections into folders and favorites (with an AI "tidy names" action). Pro folder-sync keeps everything across machines.

**Browse & edit** — schema tree, Data / Structure views, foreign keys as links, a virtualized grid with inline editing and bulk ops, a JSON row-detail panel, and structure / index / FK editing with the DDL previewed first.

**Query** — CodeMirror SQL editor with autocomplete and formatting, multi-statement scripts, saved queries and history, query variables, a visual query builder, EXPLAIN plan viewer, scheduled queries, and split panes.

**Visualize** — dashboards (pin charts, big numbers, auto-refresh, scheduled snapshots to Slack / Discord / webhooks), charts from any result, and ER diagrams from foreign keys.

**Operate** — schema and data compare with migration scripts, backup / restore, server activity (kill runaways), and users & roles management — every change shows its SQL first.

**Safety** — tag connections Local → Production; production starts read-only and destructive SQL asks you to type the table name first. Read-only queries pass a keyword guard **and** run in a read-only transaction.

**Extensions** — small sandboxed web apps using the `window.rowhouse` API; install from a folder or `.rhext` file. See [docs/EXTENSIONS.md](docs/EXTENSIONS.md).

## Databases

| Status | Databases |
| --- | --- |
| ✅ integration-tested | PostgreSQL, MySQL / MariaDB, SQLite, DuckDB, Redis, ClickHouse |
| ✅ protocol-level fake (real SQLite) | Turso / libSQL, Cloudflare D1 |
| 🧪 wired into CI | SQL Server, CockroachDB, MongoDB, Cassandra / ScyllaDB, Oracle, Elasticsearch / OpenSearch, BigQuery, Snowflake |
| 🟡 wire-compatible | Neon, Supabase, Redshift, Greenplum, TiDB, SingleStore |

Non-SQL engines keep their native idioms — mongosh-style statements for MongoDB, CQL for Cassandra / Scylla, Kibana Dev Tools requests for Elasticsearch — and grid editing follows each engine's transaction rules.

## MCP

`rowhouse-mcp` is a stdio MCP server bundled with the app. It reads the same connections and only exposes those with **"Expose to AI assistants via MCP"** enabled.

| Tool | What it does |
|---|---|
| `list_connections` · `list_tables` · `describe_table` | Connections, tables/views, columns |
| `sample_rows` · `search_schema` · `table_stats` | Sample rows, find tables/columns, row counts |
| `get_relations` · `get_ddl` · `list_objects` · `get_object_definition` | Foreign keys, DDL, functions/triggers/… |
| `list_saved_queries` · `run_saved_query` · `recent_queries` | The user's saved queries and history |
| `list_dashboards` · `run_dashboard` · `explain_query` | Dashboards (read-only) and query plans |
| `run_query` | Read-only SQL (SELECT / WITH / SHOW / EXPLAIN) |
| `execute_sql` | A write — only after you approve it in Rowhouse |

Every query passes a keyword guard and runs in a read-only transaction; writes wait for your approval in the app, and destructive ones need the table name typed.

**One click:** *Connect an AI assistant* adds Rowhouse to Claude Desktop, Claude Code, Cursor, Windsurf, VS Code, Codex, OpenCode and Gemini CLI. Or point any MCP client at the binary:

```json
{ "mcpServers": { "rowhouse": { "command": "/absolute/path/to/target/release/rowhouse-mcp" } } }
```

## Install

Download the installer for your platform from [Releases](../../releases/latest) (macOS `.dmg`, Windows `.exe` / `.msi`, Linux `.AppImage` / `.deb` / `.rpm`).

Builds are not yet code-signed. On macOS, right-click the app and choose **Open** on first launch, or run:

```bash
xattr -dr com.apple.quarantine /Applications/Rowhouse.app
```

## Build

Prerequisites: Rust (stable), Node 20+, pnpm 10, plus the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
pnpm install          # also installs git hooks (husky)
pnpm dev              # desktop app with hot reload
pnpm dev:ui           # UI only in the browser, backed by a mock API
pnpm test             # cargo test --workspace
pnpm build            # release MCP binary + installers
```

```
crates/rowhouse-core   Rust engine: drivers, connection store, read-only guard
crates/rowhouse-mcp    MCP server binary (rmcp, stdio)
apps/desktop           Tauri 2 app — React + Tailwind UI in src/, Rust shell in src-tauri/
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org). CI builds installers for every `v*` tag — see [RELEASING.md](RELEASING.md).

## License

MIT — see [LICENSE](LICENSE). © Rowhouse / [Novagen](https://www.novagen.id/).
