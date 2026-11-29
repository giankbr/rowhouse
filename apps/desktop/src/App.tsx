import { Blocks, FilePlus2, Network } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CommandPalette } from "./components/CommandPalette";
import { ConfirmDestructive } from "./components/ConfirmDestructive";
import { ApprovalCenter } from "./components/ApprovalDialog";
import { UpdateBanner } from "./components/UpdateBanner";
import { CompareView } from "./components/CompareView";
import { ConnectionDialog } from "./components/ConnectionDialog";
import { ErdView } from "./components/ErdView";
import { ImportDialog } from "./components/ImportDialog";
import { Launcher, RowhouseMark, touchRecent } from "./components/Launcher";
import { HistoryPanel } from "./components/HistoryPanel";
import { McpDialog } from "./components/McpDialog";
import { SchedulesDialog } from "./components/SchedulesDialog";
import { setWindowMode } from "./lib/windowSize";
import { loadSession, saveSession } from "./lib/session";
import { loadAppearance, saveAppearance } from "./lib/appearance";
import { QueryBuilder } from "./components/QueryBuilder";
import { ActivityDialog } from "./components/ActivityDialog";
import { RolesDialog } from "./components/RolesDialog";
import { ExtensionsDialog } from "./components/ExtensionsDialog";
import { ExtensionPanel } from "./components/ExtensionPanel";
import { DashboardView } from "./components/DashboardView";
import { SnapshotRunner } from "./components/SnapshotRunner";
import { NotebookView } from "./components/NotebookView";
import { SchemaTimeline } from "./components/SchemaTimeline";
import { DashboardsDialog, PinDialog } from "./components/DashboardsDialog";
import { RunFileDialog } from "./components/RunFileDialog";
import { FakeDataDialog } from "./components/FakeDataDialog";
import { BackupDialog } from "./components/BackupDialog";
import { SettingsDialog } from "./components/SettingsDialog";
import { Sidebar, type TableMenuAction } from "./components/Sidebar";
import { SidebarRail } from "./components/SidebarRail";
import { ConnectionSwitcher } from "./components/ConnectionSwitcher";
import { DdlDialog, NewTableDialog, TableActionDialog, type TableActionKind } from "./components/TableActions";
import { StatusBar } from "./components/StatusBar";
import { TabBar } from "./components/TabBar";
import { Titlebar } from "./components/Titlebar";
import { Kbd, cx } from "./components/ui";
import { Workspace } from "./components/Workspace";
import { api, dialogs, isTauri, newConnection, type ConnectionConfig, type DbKind, type Destructive, type Dashboard, type DashTile, type DbObject, type Notebook, type ExtensionInfo, type Filter, type Snippet, type TableInfo } from "./lib/api";
import { kindInfo } from "./lib/api";
import { mod, uid, type Tab } from "./lib/types";
import { findVars, type VarRef } from "./lib/vars";
import { VariablesDialog } from "./components/VariablesDialog";

export default function App() {
  const [connections, setConnections] = useState<ConnectionConfig[]>([]);
  const [activeConn, setActiveConn] = useState<string | null>(null);
  const [connected, setConnected] = useState<Record<string, boolean>>({});
  const [tables, setTables] = useState<Record<string, TableInfo[]>>({});
  const [objects, setObjects] = useState<Record<string, DbObject[]>>({});
  const [loadingTables, setLoadingTables] = useState(false);
  // Lazy tree: schema names (cheap) per connection, which schemas' tables are loaded,
  // and which are loading — so a server with thousands of tables stays snappy.
  const [connSchemas, setConnSchemas] = useState<Record<string, string[]>>({});
  const [loadingSchemas, setLoadingSchemas] = useState<Record<string, string[]>>({});
  const loadedSchemasRef = useRef<Record<string, string[]>>({});
  const [session] = useState(loadSession);
  const [tabs, setTabs] = useState<Tab[]>(session.tabs);
  // per split pane: last selected tab (falls back to the pane's last tab)
  const [activeByPane, setActiveByPane] = useState<[string | null, string | null]>(session.active);
  // save open tabs (not results) so they come back after a restart
  useEffect(() => {
    const t = setTimeout(() => saveSession(tabs, activeByPane), 400);
    return () => clearTimeout(t);
  }, [tabs, activeByPane]);
  const [focusedPane, setFocusedPane] = useState<0 | 1>(0);
  const [draggingTab, setDraggingTab] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ tab: Tab; sql: string; items: Destructive[] } | null>(null);
  const [importOpen, setImportOpen] = useState<boolean | string>(false);
  const [sidebar, setSidebar] = useState(() => {
    try {
      return localStorage.getItem("rh-sidebar") !== "0";
    } catch {
      return true;
    }
  });
  const [sideW, setSideW] = useState(() => {
    try {
      return Math.min(420, Math.max(190, Number(localStorage.getItem("rh-sidebar-w")) || 248));
    } catch {
      return 248;
    }
  });
  const [switcherOpen, setSwitcherOpen] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem("rh-sidebar", sidebar ? "1" : "0");
      localStorage.setItem("rh-sidebar-w", String(sideW));
    } catch {
      /* storage unavailable */
    }
  }, [sidebar, sideW]);
  const startSideDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = sideW;
    const move = (ev: MouseEvent) => setSideW(Math.min(420, Math.max(190, w0 + ev.clientX - x0)));
    const up = () => (window.removeEventListener("mousemove", move), window.removeEventListener("mouseup", up), (document.body.style.cursor = ""));
    document.body.style.cursor = "col-resize";
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };
  const [palette, setPalette] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [extensionsOpen, setExtensionsOpen] = useState(false);
  const [dashboardsOpen, setDashboardsOpen] = useState(false);
  const [pinTile, setPinTile] = useState<Omit<DashTile, "id" | "w" | "h"> | null>(null);
  const [dashList, setDashList] = useState<Dashboard[]>([]);
  const refreshDashList = useCallback(() => {
    api.dashboards
      .list()
      .then(setDashList)
      .catch(() => {});
  }, []);
  useEffect(refreshDashList, [refreshDashList]);
  useEffect(() => {
    const on = () => {
      refreshDashList();
      setTabs((ts) => ts.map((t) => (t.kind === "dashboard" ? { ...t, extEvent: { nonce: uid(), event: "reload", data: null } } : t)));
    };
    window.addEventListener("rh-dashboards-changed", on);
    return () => window.removeEventListener("rh-dashboards-changed", on);
  }, [refreshDashList]);
  const [nbList, setNbList] = useState<Notebook[]>([]);
  const refreshNbList = useCallback(() => {
    api.notebooks
      .list()
      .then(setNbList)
      .catch(() => {});
  }, []);
  useEffect(refreshNbList, [refreshNbList]);
  const [exts, setExts] = useState<ExtensionInfo[]>([]);
  useEffect(() => {
    api.ext
      .list()
      .then(setExts)
      .catch(() => {});
  }, []);
  const [runFileOpen, setRunFileOpen] = useState(false);
  const [fakeTable, setFakeTable] = useState<TableInfo | null>(null);
  const [backup, setBackup] = useState<"backup" | "restore" | null>(null);
  const [schedules, setSchedules] = useState<{ draft: { connectionId: string; sql: string; name?: string } | null } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [inlineAi, setInlineAi] = useState(false);
  const [dialog, setDialog] = useState<{ open: boolean; edit: ConnectionConfig | null; kind?: DbKind; workspace?: boolean }>({ open: false, edit: null });
  const [toast, setToastState] = useState<{ msg: string; kind: "ok" | "err" } | null>(null);
  const setToast = useCallback(
    (msg: string | null, kind: "ok" | "err" = "err") => setToastState(msg ? { msg, kind } : null),
    [],
  );
  const [version, setVersion] = useState("0.1.0");
  useEffect(() => {
    if (isTauri) import("@tauri-apps/api/app").then((m) => m.getVersion()).then(setVersion).catch(() => {});
  }, []);
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);

  useEffect(() => {
    api
      .listConnections()
      .then((cs) => {
        setConnections(cs);
        // drop restored tabs of connections that no longer exist
        setTabs((ts) => ts.filter((t) => cs.some((c) => c.id === t.connId)));
      })
      .catch((e) => setToast(String(e)));
    api.ai
      .getSettings()
      .then((r) => (setAiEnabled(r.settings.enabled && (!!r.settings.model || (r.settings.provider === "local" && !!r.settings.agent))), setInlineAi(r.settings.enabled && !!r.settings.inlineCompletions)))
      .catch(() => {});
  }, [setToast]);

  // folder sync brought in changes from another device
  useEffect(() => {
    let off: (() => void) | undefined;
    api.sync
      .onPulled((r) => {
        api.listConnections().then(setConnections).catch(() => {});
        if (r.pulledDashboards) window.dispatchEvent(new Event("rh-dashboards-changed"));
        const n = r.pulledConnections + r.pulledSnippets + (r.pulledDashboards ?? 0);
        setToast(`Synced ${n} change${n === 1 ? "" : "s"}${r.remoteDevice ? ` from ${r.remoteDevice}` : ""}`, "ok");
      })
      .then((f) => (off = f));
    return () => off?.();
  }, [setToast]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const conn = connections.find((c) => c.id === activeConn) ?? null;
  // small start window, full-size workspace
  useEffect(() => {
    setWindowMode(conn ? "workspace" : "launcher");
  }, [!!conn]); // eslint-disable-line react-hooks/exhaustive-deps
  const connTables = (activeConn && tables[activeConn]) || [];
  const visibleTabs = useMemo(() => tabs.filter((t) => t.connId === activeConn), [tabs, activeConn]);
  const paneTabs = useCallback((p: 0 | 1) => visibleTabs.filter((t) => (t.pane ?? 0) === p), [visibleTabs]);
  const split = paneTabs(1).length > 0;
  const focused: 0 | 1 = split ? focusedPane : 0;
  const activeIn = useCallback(
    (p: 0 | 1) => {
      const list = paneTabs(p);
      return list.find((t) => t.id === activeByPane[p]) ?? list[list.length - 1] ?? null;
    },
    [paneTabs, activeByPane],
  );
  const tab = activeIn(focused);
  const activeTab = tab?.id ?? null;

  const selectTab = useCallback(
    (id: string) => {
      const t = tabs.find((x) => x.id === id);
      if (!t) return;
      const p = (t.pane ?? 0) as 0 | 1;
      setActiveByPane((a) => (p === 0 ? [id, a[1]] : [a[0], id]));
      setFocusedPane(p);
    },
    [tabs],
  );

  /** Add a tab to the focused pane and select it. */
  const addTab = useCallback(
    (t: Tab) => {
      const p = focused;
      setTabs((ts) => [...ts, { ...t, pane: p }]);
      setActiveByPane((a) => (p === 0 ? [t.id, a[1]] : [a[0], t.id]));
      setFocusedPane(p);
    },
    [focused],
  );

  /** Drag & drop: move a tab into `pane`, before `beforeId` or at the end. */
  const moveTab = useCallback((id: string, pane: 0 | 1, beforeId: string | null) => {
    setTabs((ts) => {
      const t = ts.find((x) => x.id === id);
      if (!t) return ts;
      const rest = ts.filter((x) => x.id !== id);
      const moved = { ...t, pane };
      let at = beforeId ? rest.findIndex((x) => x.id === beforeId) : -1;
      if (at < 0) {
        const lastInPane = rest.reduce((acc, x, i) => (x.connId === t.connId && (x.pane ?? 0) === pane ? i : acc), -1);
        at = lastInPane + 1 || rest.length;
      }
      return [...rest.slice(0, at), moved, ...rest.slice(at)];
    });
    setActiveByPane((a) => (pane === 0 ? [id, a[1]] : [a[0], id]));
    setFocusedPane(pane);
  }, []);

  const patchTab = useCallback((id: string, patch: Partial<Tab>) => {
    setTabs((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  // Fetch one schema's tables and merge them in (lazy tree expansion).
  const loadSchemaTables = useCallback(async (id: string, schema: string) => {
    if ((loadedSchemasRef.current[id] ?? []).includes(schema)) return;
    setLoadingSchemas((m) => ({ ...m, [id]: [...(m[id] ?? []), schema] }));
    try {
      const list = await api.listTablesIn(id, schema);
      setTables((t) => ({ ...t, [id]: [...(t[id] ?? []).filter((x) => x.schema !== schema), ...list] }));
      loadedSchemasRef.current[id] = [...(loadedSchemasRef.current[id] ?? []), schema];
    } catch (e) {
      setToast(String(e));
    } finally {
      setLoadingSchemas((m) => ({ ...m, [id]: (m[id] ?? []).filter((s) => s !== schema) }));
    }
  }, [setToast]);

  const loadTables = useCallback(async (id: string) => {
    setLoadingTables(true);
    try {
      await api.connect(id);
      setConnected((c) => ({ ...c, [id]: true }));
      const schemaNames = await api.listSchemas(id);
      setConnSchemas((s) => ({ ...s, [id]: schemaNames }));
      const prevLoaded = loadedSchemasRef.current[id] ?? [];
      setTables((t) => ({ ...t, [id]: [] }));
      loadedSchemasRef.current[id] = [];
      // One schema (SQLite, a single Postgres schema, or a MySQL database selected):
      // load everything eagerly. Many schemas (MySQL "All databases"): load lazily,
      // only the schemas the user had open, so the tree appears instantly.
      if (schemaNames.length <= 1) {
        const list = await api.listTables(id);
        setTables((t) => ({ ...t, [id]: list }));
        loadedSchemasRef.current[id] = schemaNames.length ? schemaNames : [...new Set(list.map((x) => x.schema))];
        api
          .listObjects(id)
          .then((o) => setObjects((m) => ({ ...m, [id]: o })))
          .catch(() => setObjects((m) => ({ ...m, [id]: [] })));
      } else {
        setObjects((m) => ({ ...m, [id]: [] }));
        for (const sc of prevLoaded.filter((s) => schemaNames.includes(s))) await loadSchemaTables(id, sc);
      }
      // schema timeline: keep a snapshot when the schema changed (throttled in the backend)
      api.timeline.record(id).catch(() => {});
    } catch (e) {
      setConnected((c) => ({ ...c, [id]: false }));
      setToast(String(e));
    } finally {
      setLoadingTables(false);
    }
  }, [loadSchemaTables, setToast]);

  const execTab = useCallback(
    async (t: Tab, sqlOverride?: string) => {
      patchTab(t.id, { running: true, error: undefined, showPlan: false });
      if (t.kind === "table" && t.schema && t.table && !sqlOverride) {
        // table tabs browse server-side: filters, sort and paging become SQL
        try {
          const page = await api.tablePage(t.connId, {
            schema: t.schema,
            table: t.table,
            filters: t.filters ?? [],
            sort: t.sort ?? null,
            limit: t.pageSize ?? 300,
            offset: t.offset ?? 0,
            count: true,
          });
          setConnected((c) => ({ ...c, [t.connId]: true }));
          patchTab(t.id, {
            output: { results: [page.result], elapsed_ms: page.elapsed_ms },
            total: page.total,
            sql: page.sql,
            running: false,
            resultIndex: 0,
            pending: undefined,
          });
        } catch (e) {
          patchTab(t.id, { error: String(e), running: false, output: undefined });
        }
        return;
      }
      const runId = uid();
      patchTab(t.id, { runId, runStarted: Date.now() });
      try {
        const timeout = loadAppearance().queryTimeoutSec;
        const sql = sqlOverride ?? t.sql;
        const output = await api.runQuery(t.connId, sql, undefined, runId, timeout ? timeout * 1000 : undefined);
        setConnected((c) => ({ ...c, [t.connId]: true }));
        // same SQL as last time: keep the previous result to diff against
        const same = !!t.output && !t.error && t.lastRunSql?.trim() === sql.trim();
        patchTab(t.id, {
          output,
          running: false,
          resultIndex: 0,
          pending: undefined,
          prev: same ? t.output : undefined,
          prevAt: same ? t.lastRunAt : undefined,
          lastRunSql: sql,
          lastRunAt: Date.now(),
          showDiff: same ? t.showDiff : false,
        });
        // DDL may have changed the schema.
        if (/^\s*(create|drop|alter)\b/i.test(sqlOverride ?? t.sql)) {
          loadTables(t.connId);
          api.timeline.record(t.connId, true).catch(() => {});
        }
      } catch (e) {
        patchTab(t.id, { error: String(e), running: false, output: undefined });
      }
    },
    [patchTab, loadTables],
  );

  const [dbOverride, setDbOverride] = useState<Record<string, string>>({});
  const switchDb = useCallback(
    async (db: string) => {
      if (!activeConn) return;
      try {
        await api.switchDatabase(activeConn, db);
        setDbOverride((m) => {
          const next = { ...m };
          if (db) next[activeConn] = db;
          else delete next[activeConn];
          return next;
        });
        loadTables(activeConn);
        setToast(db ? `Switched to ${db}` : "Showing all databases", "ok");
      } catch (e) {
        setToast(String(e));
      }
    },
    [activeConn, loadTables, setToast],
  );

  const cancelTab = useCallback(
    (t: Tab) => {
      if (t.running && t.runId) api.cancelQuery(t.connId, t.runId).catch((e) => setToast(String(e)));
    },
    [setToast],
  );

  /** Run, but stop for a typed confirmation on DROP / TRUNCATE / unfiltered DELETE & UPDATE. */
  const [varReq, setVarReq] = useState<{ tab: Tab; sql: string; vars: VarRef[]; initial: Record<string, string> } | null>(null);
  const runTab = useCallback(
    async (t: Tab, sqlOverride?: string, varsDone = false) => {
      const sql = sqlOverride ?? t.sql;
      if (t.kind === "query" && !varsDone) {
        const dialect = kindInfo(connections.find((c) => c.id === t.connId)?.kind ?? "postgres").dialect;
        const vars = findVars(sql, dialect);
        if (vars.length) {
          (document.activeElement as HTMLElement | null)?.blur();
          return setVarReq({ tab: t, sql, vars, initial: t.vars ?? {} });
        }
      }
      if (t.kind === "query") {
        const items = await api.checkDestructive(sql).catch(() => [] as Destructive[]);
        if (items.length) {
          // close editor popups (autocomplete) before the modal takes over
          (document.activeElement as HTMLElement | null)?.blur();
          return setConfirm({ tab: t, sql, items });
        }
      }
      execTab(t, sqlOverride);
    },
    [execTab, connections],
  );

  const selectConnection = useCallback(
    (id: string) => {
      touchRecent(id);
      setActiveConn(id);
      if (!tables[id]?.length) loadTables(id);
    },
    [tables, loadTables],
  );

  const newQuery = useCallback(
    (sql?: string) => {
      if (!activeConn) return;
      if (sql === undefined) {
        const k = connections.find((c) => c.id === activeConn)?.kind;
        sql = k && kindInfo(k).dialect === "redis" ? "PING" : k === "mongodb" ? "show collections" : "SELECT 1;";
      }
      const n = tabs.filter((t) => t.kind === "query" && t.connId === activeConn).length + 1;
      addTab({ id: uid(), kind: "query", title: `Query ${n}`, connId: activeConn, sql });
    },
    [activeConn, tabs, addTab, connections],
  );

  const openErd = useCallback(() => {
    if (!activeConn) return;
    const existing = tabs.find((t) => t.kind === "erd" && t.connId === activeConn);
    if (existing) return selectTab(existing.id);
    addTab({ id: uid(), kind: "erd", title: "Diagram", connId: activeConn, sql: "" });
  }, [activeConn, tabs, addTab, selectTab]);

  const openBuilder = useCallback(() => {
    if (!activeConn) return;
    const d = kindInfo(connections.find((c) => c.id === activeConn)?.kind ?? "postgres").dialect;
    if (d === "redis" || d === "mongodb" || d === "cql") return setToast("The query builder works with SQL databases");
    const existing = tabs.find((t) => t.kind === "builder" && t.connId === activeConn);
    if (existing) return selectTab(existing.id);
    addTab({ id: uid(), kind: "builder", title: "Query builder", connId: activeConn, sql: "" });
  }, [activeConn, tabs, addTab, selectTab, connections]);

  /** New query tab with `sql`, optionally run right away. */
  const openQuery = useCallback(
    (connId: string, sql: string, run: boolean) => {
      const n = tabs.filter((t) => t.kind === "query" && t.connId === connId).length + 1;
      const t: Tab = { id: uid(), kind: "query", title: `Query ${n}`, connId, sql };
      addTab(t);
      if (run) runTab(t);
    },
    [tabs, addTab, runTab],
  );

  const pickHistory = useCallback(
    (sql: string, snippet?: Snippet) => {
      if (snippet) {
        if (!activeConn) return;
        const open = tabs.find((t) => t.snippetId === snippet.id && t.connId === activeConn);
        if (open) return selectTab(open.id);
        return addTab({ id: uid(), kind: "query", title: snippet.name, connId: activeConn, sql, snippetId: snippet.id });
      }
      if (tab?.kind === "query") patchTab(tab.id, { sql });
      else newQuery(sql);
    },
    [tab, patchTab, newQuery, activeConn, tabs, selectTab, addTab],
  );

  const openDatabaseFile = useCallback(async () => {
    const path = await dialogs.openAny("Database file", ["db", "sqlite", "sqlite3", "duckdb", "ddb"]);
    if (!path) return;
    const kind = /\.(duckdb|ddb)$/i.test(path) ? "duckdb" : "sqlite";
    const name = path.split(/[\\/]/).pop() ?? "database";
    const existing = connections.find((c) => c.file === path);
    if (existing) return selectConnection(existing.id);
    try {
      const saved = await api.saveConnection({ ...newConnection(kind), name, file: path });
      setConnections((cs) => [...cs, saved]);
      selectConnection(saved.id);
    } catch (e) {
      setToast(String(e));
    }
  }, [connections, selectConnection, setToast]);

  const openCompare = useCallback(() => {
    if (!activeConn) return;
    const existing = tabs.find((t) => t.kind === "compare" && t.connId === activeConn);
    if (existing) return selectTab(existing.id);
    addTab({ id: uid(), kind: "compare", title: "Compare", connId: activeConn, sql: "" });
  }, [activeConn, tabs, addTab, selectTab]);

  /** Open SQL in a new query tab on (possibly another) connection. */
  const openSqlOn = useCallback(
    (connId: string, sql: string) => {
      setActiveConn(connId);
      if (!tables[connId]?.length) loadTables(connId);
      const t: Tab = { id: uid(), kind: "query", title: "Migration", connId, sql, pane: focused };
      setTabs((ts) => [...ts, t]);
      setActiveByPane((a) => (focused === 0 ? [t.id, a[1]] : [a[0], t.id]));
    },
    [tables, loadTables, focused],
  );

  const openTable = useCallback(
    async (info: TableInfo, view: "data" | "structure" = "data", filters?: Filter[]) => {
      if (!activeConn) return;
      const existing = tabs.find(
        (t) => t.kind === "table" && t.connId === activeConn && t.schema === info.schema && t.table === info.name,
      );
      if (existing) {
        if (view === "structure") patchTab(existing.id, { view });
        if (filters) {
          const next = { ...existing, filters, offset: 0, view: "data" as const };
          patchTab(existing.id, { filters, offset: 0, view: "data" });
          execTab(next);
        }
        return selectTab(existing.id);
      }
      const sql = await api.tableSql(activeConn, info.schema, info.name);
      const t: Tab = {
        id: uid(),
        kind: "table",
        title: info.name,
        connId: activeConn,
        sql,
        schema: info.schema,
        table: info.name,
        view,
        filters,
      };
      addTab(t);
      runTab(t);
      // Column metadata (primary key) decides whether the grid is editable.
      api
        .describeTable(activeConn, info.schema, info.name)
        .then((columns) => patchTab(t.id, { columns }))
        .catch((e) => setToast(String(e)));
    },
    [activeConn, tabs, runTab, patchTab, addTab, selectTab, setToast, execTab],
  );

  // restored table tabs load their data the first time they're shown
  useEffect(() => {
    for (const p of [0, 1] as const) {
      const t = activeIn(p);
      if (!t?.stale || !t.schema || !t.table) continue;
      patchTab(t.id, { stale: false });
      execTab(t);
      api
        .describeTable(t.connId, t.schema, t.table)
        .then((columns) => patchTab(t.id, { columns }))
        .catch(() => {});
    }
  }, [activeIn, execTab, patchTab]);

  const closeTab = useCallback((id: string) => {
    // the pane falls back to its last remaining tab; an empty right pane closes the split
    setTabs((ts) => ts.filter((t) => t.id !== id));
  }, []);

  const [tableDlg, setTableDlg] = useState<{ t: TableInfo; kind: TableActionKind } | null>(null);
  const [ddlTable, setDdlTable] = useState<TableInfo | null>(null);
  const [newTableOpen, setNewTableOpen] = useState(false);

  const onTableMenu = useCallback(
    async (t: TableInfo, action: TableMenuAction) => {
      if (!activeConn) return;
      switch (action) {
        case "open":
          return openTable(t);
        case "structure":
          return openTable(t, "structure");
        case "ddl":
          return setDdlTable(t);
        case "generate":
          return setFakeTable(t);
        case "query": {
          const sql = await api.tableSql(activeConn, t.schema, t.name).catch(() => "");
          return openQuery(activeConn, sql, false);
        }
        case "copy-name":
          await navigator.clipboard.writeText(t.name);
          return setToast("Name copied", "ok");
        case "copy-select": {
          const sql = await api.tableSql(activeConn, t.schema, t.name);
          await navigator.clipboard.writeText(sql);
          return setToast("SELECT copied", "ok");
        }
        case "export": {
          const path = await dialogs.save(`${t.name}.csv`, "csv");
          if (!path) return;
          const ext = path.split(".").pop()?.toLowerCase();
          const format = ext === "json" || ext === "sql" ? ext : "csv";
          try {
            const sql = await api.tableSqlAll(activeConn, t.schema, t.name);
            const n = await api.exportQuery(activeConn, sql, format, path, t.schema, t.name);
            setToast(`Exported ${n.toLocaleString()} rows → ${path.split(/[\\/]/).pop()}`, "ok");
          } catch (e) {
            setToast(String(e));
          }
          return;
        }
        default:
          return setTableDlg({ t, kind: action });
      }
    },
    [activeConn, openTable, openQuery, setToast],
  );

  /** After rename / drop: close or retitle tabs showing the old table, reload the list. */
  const afterTableAction = useCallback(
    (msg: string, renamedTo?: string) => {
      const d = tableDlg;
      setTableDlg(null);
      setToast(msg, "ok");
      if (!activeConn || !d) return;
      loadTables(activeConn);
      const match = (x: Tab) => x.kind === "table" && x.connId === activeConn && x.schema === d.t.schema && x.table === d.t.name;
      if (d.kind === "drop") tabs.filter(match).forEach((x) => closeTab(x.id));
      else if (d.kind === "rename" && renamedTo) tabs.filter(match).forEach((x) => closeTab(x.id));
      else if (d.kind === "truncate") tabs.filter(match).forEach((x) => execTab(x));
    },
    [tableDlg, activeConn, loadTables, tabs, setToast, closeTab, execTab],
  );

  const openDashboard = useCallback(
    (d: Dashboard) => {
      refreshDashList();
      if (d.connectionId !== activeConn && connections.some((c) => c.id === d.connectionId)) selectConnection(d.connectionId);
      const existing = tabs.find((t) => t.kind === "dashboard" && t.dashboardId === d.id);
      if (existing) {
        patchTab(existing.id, { title: d.name });
        return selectTab(existing.id);
      }
      addTab({ id: uid(), kind: "dashboard", title: d.name, connId: d.connectionId, sql: "", dashboardId: d.id });
    },
    [tabs, activeConn, connections, selectConnection, patchTab, selectTab, addTab, refreshDashList],
  );

  const openNotebook = useCallback(
    (n: Notebook) => {
      refreshNbList();
      if (n.connectionId !== activeConn && connections.some((c) => c.id === n.connectionId)) selectConnection(n.connectionId);
      const existing = tabs.find((t) => t.kind === "notebook" && t.notebookId === n.id);
      if (existing) {
        patchTab(existing.id, { title: n.name });
        return selectTab(existing.id);
      }
      addTab({ id: uid(), kind: "notebook", title: n.name, connId: n.connectionId, sql: "", notebookId: n.id });
    },
    [tabs, activeConn, connections, selectConnection, patchTab, selectTab, addTab, refreshNbList],
  );
  const newNotebook = useCallback(async () => {
    if (!activeConn) return setToast("Open a connection first");
    try {
      const n = await api.notebooks.save({
        id: uid(),
        name: `Notebook ${nbList.length + 1}`,
        connectionId: activeConn,
        cells: [
          { id: uid(), kind: "markdown", source: "# Notes\n\nWhat this notebook answers." },
          { id: uid(), kind: "sql", source: "", view: "table" },
        ],
        params: {},
        updatedAt: 0,
      });
      openNotebook(n);
    } catch (e) {
      setToast(String(e));
    }
  }, [activeConn, nbList.length, openNotebook]);

  /** Open (or focus) an extension panel tab, optionally delivering an event to it. */
  const openExtPanel = useCallback(
    (x: ExtensionInfo, panel: string, event?: { event: string; data: unknown }) => {
      const ev = event ? { ...event, nonce: uid() } : undefined;
      const existing = tabs.find((t) => t.kind === "extension" && t.ext === x.manifest.id && t.panel === panel);
      if (existing) {
        if (ev) patchTab(existing.id, { extEvent: ev, connId: activeConn ?? existing.connId });
        return selectTab(existing.id);
      }
      const title = x.manifest.contributes.panels.find((p) => p.id === panel)?.title ?? x.manifest.name;
      addTab({ id: uid(), kind: "extension", title, connId: activeConn ?? "", sql: "", ext: x.manifest.id, panel, extEvent: ev });
    },
    [tabs, activeConn, patchTab, selectTab, addTab],
  );

  const splitRight = useCallback(() => {
    const left = paneTabs(0);
    const cur = activeIn(0);
    if (cur && left.length > 1) moveTab(cur.id, 1, null);
    else if (activeConn) {
      const n = tabs.filter((t) => t.kind === "query" && t.connId === activeConn).length + 1;
      const t: Tab = { id: uid(), kind: "query", title: `Query ${n}`, connId: activeConn, sql: "SELECT 1;", pane: 1 };
      setTabs((ts) => [...ts, t]);
      setActiveByPane((a) => [a[0], t.id]);
      setFocusedPane(1);
    }
  }, [paneTabs, activeIn, moveTab, activeConn, tabs]);

  const setView = useCallback(
    async (t: Tab, v: "data" | "structure") => {
      patchTab(t.id, { view: v });
      if (!t.columns && t.schema && t.table) {
        try {
          patchTab(t.id, { columns: await api.describeTable(t.connId, t.schema, t.table) });
        } catch (e) {
          setToast(String(e));
        }
      }
    },
    [patchTab, setToast],
  );

  // Global shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const m = e.metaKey || e.ctrlKey;
      if (!m) return;
      const k = e.key.toLowerCase();
      if (k === "k" || k === "p") (e.preventDefault(), setPalette((p) => !p));
      else if (k === "t") (e.preventDefault(), newQuery());
      else if (k === "m" && e.shiftKey) {
        e.preventDefault();
        const a = loadAppearance();
        saveAppearance({ ...a, maskAll: !a.maskAll });
        setToast(a.maskAll ? "Screenshot mode off" : "Screenshot mode on — personal data is masked", "ok");
      }
      else if (k === "w" && activeTab) (e.preventDefault(), closeTab(activeTab));
      else if (k === "b") (e.preventDefault(), setSidebar((s) => !s));
      else if (k === "o") (e.preventDefault(), setSwitcherOpen((o) => !o));
      else if (k === "y") (e.preventDefault(), setHistoryOpen((h) => !h));
      else if (k === "\\") (e.preventDefault(), splitRight());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newQuery, closeTab, activeTab, splitRight]);

  const schemas = useMemo(() => [...new Set(connTables.map((t) => t.schema))], [connTables]);

  const renderPane = (p: 0 | 1) => {
    const t = activeIn(p);
    const isFocused = focused === p;
    return (
      <div
        className={cx("@container flex min-w-0 flex-1 flex-col", p === 1 && "border-l border-line")}
        onMouseDownCapture={() => p !== focusedPane && setFocusedPane(p)}
      >
        <TabBar
          tabs={paneTabs(p)}
          activeId={t?.id ?? null}
          focused={isFocused && split}
          onSelect={selectTab}
          onClose={closeTab}
          onNew={() => (setFocusedPane(p), newQuery())}
          onDropTab={(id, before) => moveTab(id, p, before)}
          onSplit={!split && p === 0 ? splitRight : undefined}
          onDragState={setDraggingTab}
        />
        {t ? (
          t.kind === "compare" ? (
            <CompareView key={t.id} connections={connections} currentId={t.connId} onOpenSql={openSqlOn} onToast={setToast} />
          ) : t.kind === "builder" && connections.some((c) => c.id === t.connId) ? (
            <QueryBuilder
              key={t.id}
              conn={connections.find((c) => c.id === t.connId)!}
              state={t.qb}
              onState={(qb) => patchTab(t.id, { qb })}
              onOpenSql={(sql) => openQuery(t.connId, sql, false)}
              onRunSql={(sql) => openQuery(t.connId, sql, true)}
              onToast={setToast}
            />
          ) : t.kind === "timeline" && connections.some((c) => c.id === t.connId) ? (
            <SchemaTimeline key={t.id} conn={connections.find((c) => c.id === t.connId)!} onOpenSql={(sql) => openQuery(t.connId, sql, false)} onToast={setToast} />
          ) : t.kind === "notebook" && t.notebookId ? (
            <NotebookView
              key={t.id}
              notebookId={t.notebookId}
              conn={connections.find((c) => c.id === t.connId)}
              tables={tables[t.connId] ?? []}
              onToast={setToast}
              onDeleted={() => (closeTab(t.id), refreshNbList(), setToast("Notebook deleted", "ok"))}
            />
          ) : t.kind === "dashboard" && t.dashboardId ? (
            <DashboardView
              key={t.id + (t.extEvent?.nonce ?? "")}
              dashboardId={t.dashboardId}
              conn={connections.find((c) => c.id === t.connId)}
              onOpenQuery={(sql) => openQuery(t.connId, sql, false)}
              onToast={setToast}
              onDeleted={() => (closeTab(t.id), refreshDashList(), setToast("Dashboard deleted", "ok"))}
            />
          ) : t.kind === "extension" ? (
            <ExtensionPanel
              key={t.id}
              ext={exts.find((x) => x.manifest.id === t.ext && x.enabled)}
              conn={connections.find((c) => c.id === (activeConn ?? t.connId))}
              event={t.extEvent}
              onToast={setToast}
              onOpenQuery={(sql) => activeConn && openQuery(activeConn, sql, false)}
              onOpenTable={(info) => openTable(info)}
            />
          ) : t.kind === "erd" ? (
            <ErdView
              key={t.id}
              connId={t.connId}
              schemas={schemas}
              onToast={setToast}
              onOpenTable={(schema, name) => {
                const info = connTables.find((x) => x.schema === schema && x.name === name);
                if (info) openTable(info);
              }}
            />
          ) : (
            <Workspace
              key={t.id}
              tab={t}
              conn={conn ?? undefined}
              tables={connTables}
              active={isFocused}
              onChange={(patch) => patchTab(t.id, patch)}
              onRun={(sql) => runTab(t, sql)}
              onCancel={() => cancelTab(t)}
              onBrowse={(patch) => {
                const next = { ...t, ...patch };
                patchTab(t.id, patch);
                execTab(next);
              }}
              onView={(v) => setView(t, v)}
              onFollow={(target, filters) => openTable({ ...target, kind: "table" }, "data", filters)}
              onPin={(tile) => setPinTile(tile)}
              resultActions={exts
                .filter((x) => x.enabled && x.granted.includes("result"))
                .flatMap((x) => x.manifest.contributes.resultActions.map((a) => ({ ext: x.manifest.id, id: a.id, title: a.title })))}
              onResultAction={(extId, action, result) => {
                const x = exts.find((e) => e.manifest.id === extId);
                const panel = x?.manifest.contributes.panels[0]?.id;
                if (x && panel) openExtPanel(x, panel, { event: "result", data: { action, result, sql: t.sql } });
              }}
              onToast={setToast}
              onHistory={() => setHistoryOpen((h) => !h)}
              onSchedule={(sql) => setSchedules({ draft: { connectionId: t.connId, sql, name: t.snippetId ? t.title : "" } })}
              aiEnabled={aiEnabled}
              inlineAi={inlineAi}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )
        ) : (
          <Empty>
            <div className="w-full max-w-md px-6">
              <div className="mb-5 flex flex-col items-center gap-2 text-center">
                <span className="pointer-events-none text-fg/90">
                  <RowhouseMark size={34} />
                </span>
                {conn && <h2 className="text-sm font-semibold">{conn.name}</h2>}
                <p className="text-xs text-muted">Pick a table on the left, or start here.</p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <StartCard icon={<FilePlus2 size={16} />} label="New query" keys={[mod, "T"]} primary onClick={() => newQuery()} />
                <StartCard icon={<Blocks size={16} />} label="Query builder" onClick={openBuilder} />
                <StartCard icon={<Network size={16} />} label="Diagram" onClick={openErd} />
              </div>
              <div className="mt-4 rounded-xl border border-line bg-panel/50 p-3">
                <Shortcuts />
              </div>
            </div>
          </Empty>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col">
      {conn && (
      <Titlebar
        conn={conn}
        dark={dark}
        onToggleTheme={() => setDark((d) => !d)}
        onToggleSidebar={() => setSidebar((s) => !s)}
        onSwitch={() => setSwitcherOpen((o) => !o)}
        onPalette={() => setPalette(true)}
        onMcp={() => setMcpOpen(true)}
        onSettings={() => setSettingsOpen(true)}
        onHome={() => setActiveConn(null)}
        database={conn ? dbOverride[conn.id] : null}
        onSwitchDb={switchDb}
        onTool={(t) =>
          t === "builder"
            ? openBuilder()
            : t === "erd"
              ? openErd()
              : t === "compare"
                ? openCompare()
                : t === "schedules"
                  ? setSchedules({ draft: null })
                  : t === "activity"
                    ? setActivityOpen(true)
                    : t === "roles"
                      ? setRolesOpen(true)
                      : t === "runfile"
                        ? setRunFileOpen(true)
                        : t === "extensions"
                          ? setExtensionsOpen(true)
                          : t === "dashboards"
                            ? setDashboardsOpen(true)
                            : setBackup(t)
        }
      />
      )}

      <div className="flex min-h-0 flex-1">
        {conn && (
        <div className="relative flex shrink-0 border-r border-line" style={{ width: sidebar ? sideW : 44 }}>
          {!sidebar ? (
            <SidebarRail
              conn={conn}
              onExpand={() => setSidebar(true)}
              onSwitch={() => setSwitcherOpen((o) => !o)}
              onNewQuery={() => newQuery()}
              onErd={openErd}
              onHistory={() => setHistoryOpen((h) => !h)}
              onPalette={() => setPalette(true)}
            />
          ) : null}
          {!sidebar && (
            <ConnectionSwitcher
              anchor="rail"
              anchorRect={{ x: 50, y: 48 }}
              connections={connections}
              activeId={activeConn}
              connected={connected}
              open={switcherOpen}
              onOpenChange={setSwitcherOpen}
              onSelect={selectConnection}
              onEdit={(c) => setDialog({ open: true, edit: c })}
              onNew={() => setDialog({ open: true, edit: null })}
              onImport={() => setImportOpen(true)}
            />
          )}
          <div className={cx("h-full min-w-0 flex-1", !sidebar && "hidden")}>
            <Sidebar
              connected={connected}
              switcherOpen={switcherOpen && sidebar}
              onSwitcherOpen={setSwitcherOpen}
              connections={connections}
              activeId={activeConn}
              tables={connTables}
              schemas={(activeConn && connSchemas[activeConn]) || []}
              loadingSchemas={(activeConn && loadingSchemas[activeConn]) || []}
              onLoadSchema={(schema) => activeConn && loadSchemaTables(activeConn, schema)}
              loadingTables={loadingTables}
              onSelect={selectConnection}
              onEdit={(c) => setDialog({ open: true, edit: c })}
              onNew={() => setDialog({ open: true, edit: null })}
              onOpenTable={openTable}
              onRefresh={() => activeConn && loadTables(activeConn)}
              onImport={() => setImportOpen(true)}
              onErd={openErd}
              onCompare={openCompare}
              onTableMenu={onTableMenu}
              objects={(activeConn && objects[activeConn]) || []}
              onOpenObject={async (o) => {
                if (!activeConn) return;
                if (o.kind === "matview") return openTable({ schema: o.schema, name: o.name, kind: "view" });
                try {
                  const sql = await api.objectDefinition(activeConn, o);
                  const t: Tab = { id: uid(), kind: "query", title: o.name, connId: activeConn, sql };
                  addTab(t);
                } catch (e) {
                  setToast(String(e));
                }
              }}
              onNewTable={() => setNewTableOpen(true)}
              canEdit={!!conn && kindInfo(conn.kind).dialect !== "redis"}
            />
          </div>
          {sidebar && <div onMouseDown={startSideDrag} onDoubleClick={() => setSideW(248)} className="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize hover:bg-accent/30" title="Drag to resize · double-click to reset" />}
        </div>
        )}

        <main className="relative flex min-w-0 flex-1">
          {conn ? (
            <>
              {renderPane(0)}
              {split && renderPane(1)}
              {draggingTab && !split && paneTabs(0).length > 1 && (
                <div
                  className="animate-fade absolute inset-y-0 right-0 z-20 flex w-1/3 items-center justify-center border-2 border-dashed border-accent bg-accent-soft/60 text-xs font-medium text-accent"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const id = e.dataTransfer.getData("application/x-rowhouse-tab");
                    setDraggingTab(null);
                    if (id) moveTab(id, 1, null);
                  }}
                >
                  Drop to split right
                </div>
              )}
            </>
          ) : (
            <Launcher
              connections={connections}
              version={version}
              onOpen={selectConnection}
              onEdit={(c) => setDialog({ open: true, edit: c })}
              onNew={(kind) => setDialog({ open: true, edit: null, kind })}
              onImport={(path) => setImportOpen(path ?? true)}
              onOpenFile={openDatabaseFile}
              onMcp={() => setMcpOpen(true)}
              onSettings={() => setSettingsOpen(true)}
              onRenamed={(saved) =>
                setConnections((cs) => cs.map((c) => saved.find((s) => s.id === c.id) ?? c))
              }
            />
          )}
        </main>
        <HistoryPanel connId={activeConn} open={historyOpen && !!conn} onClose={() => setHistoryOpen(false)} onPick={pickHistory} />
      </div>

      {conn && <StatusBar tab={tab} connected={!!(activeConn && connected[activeConn])} />}

      <ConnectionDialog
        open={dialog.open}
        initial={dialog.edit}
        initialKind={dialog.kind}
        workspace={dialog.workspace}
        connections={connections}
        onClose={() => setDialog({ open: false, edit: null })}
        onSaved={(c) => {
          setConnections((cs) => (cs.some((x) => x.id === c.id) ? cs.map((x) => (x.id === c.id ? c : x)) : [...cs, c]));
          setDialog({ open: false, edit: null });
          setTables((t) => ({ ...t, [c.id]: [] }));
          setActiveConn(c.id);
          loadTables(c.id);
        }}
        onDeleted={(id) => {
          setConnections((cs) => cs.filter((x) => x.id !== id));
          setTabs((ts) => ts.filter((t) => t.connId !== id));
          if (activeConn === id) setActiveConn(null);
          setDialog({ open: false, edit: null });
        }}
      />
      <McpDialog open={mcpOpen} onClose={() => setMcpOpen(false)} />
      <VariablesDialog
        request={varReq}
        dialect={kindInfo(connections.find((c) => c.id === varReq?.tab.connId)?.kind ?? "postgres").dialect}
        onClose={() => setVarReq(null)}
        onRun={(values, sql) => {
          const r = varReq!;
          setVarReq(null);
          patchTab(r.tab.id, { vars: { ...(r.tab.vars ?? {}), ...values } });
          runTab(r.tab, sql, true);
        }}
      />
      {conn && (
        <>
          <TableActionDialog conn={conn} table={tableDlg?.t ?? null} kind={tableDlg?.kind ?? null} onClose={() => setTableDlg(null)} onDone={afterTableAction} onToast={setToast} />
          <DdlDialog conn={conn} table={ddlTable} onClose={() => setDdlTable(null)} onOpenInQuery={(sql) => openQuery(conn.id, sql, false)} />
          <NewTableDialog
            conn={conn}
            open={newTableOpen}
            schemas={[...new Set(connTables.map((t) => t.schema))]}
            defaultSchema={connTables[0]?.schema ?? (kindInfo(conn.kind).dialect === "sqlite" ? "main" : kindInfo(conn.kind).dialect === "postgres" ? "public" : conn.database ?? "main")}
            onClose={() => setNewTableOpen(false)}
            onCreated={(t) => {
              setNewTableOpen(false);
              setToast(`Created ${t.name}`, "ok");
              loadTables(conn.id);
              openTable(t, "structure");
            }}
            onToast={setToast}
          />
        </>
      )}
      <RunFileDialog
        conn={conn}
        open={runFileOpen}
        onClose={() => setRunFileOpen(false)}
        onDone={(p) => {
          if (conn && p.done > 0) loadTables(conn.id);
          setToast(p.failed ? `Finished with ${p.failed} error${p.failed === 1 ? "" : "s"}` : `Ran ${p.done.toLocaleString()} statements`, p.failed ? "err" : "ok");
        }}
      />
      {conn && fakeTable && (
        <FakeDataDialog
          conn={conn}
          table={fakeTable}
          onClose={() => setFakeTable(null)}
          onToast={setToast}
          onDone={(t, n) => {
            setFakeTable(null);
            setToast(`Inserted ${n.toLocaleString()} rows into ${t.name}`, "ok");
            tabs.filter((x) => x.kind === "table" && x.connId === conn.id && x.schema === t.schema && x.table === t.name).forEach((x) => execTab(x));
          }}
        />
      )}
      <SnapshotRunner connections={connections} />
      <DashboardsDialog open={dashboardsOpen} conn={conn} connections={connections} onClose={() => setDashboardsOpen(false)} onOpen={openDashboard} onToast={setToast} />
      <PinDialog
        open={!!pinTile}
        conn={conn}
        tile={pinTile}
        onClose={() => setPinTile(null)}
        onToast={setToast}
        onPinned={(d) => {
          refreshDashList();
          const open = tabs.find((x) => x.kind === "dashboard" && x.dashboardId === d.id);
          if (open) patchTab(open.id, { extEvent: { nonce: uid(), event: "reload", data: null } });
        }}
      />
      <ExtensionsDialog
        open={extensionsOpen}
        onClose={() => setExtensionsOpen(false)}
        onChanged={setExts}
        onOpenPanel={(x, panel) => openExtPanel(x, panel)}
        onToast={setToast}
      />
      <RolesDialog conn={conn} open={rolesOpen} tables={connTables} onClose={() => setRolesOpen(false)} onToast={setToast} />
      <ActivityDialog conn={conn} open={activityOpen} onClose={() => setActivityOpen(false)} onToast={setToast} />
      <BackupDialog mode={backup} conn={conn} tables={connTables} onClose={() => setBackup(null)} onRestored={() => activeConn && loadTables(activeConn)} />
      <SchedulesDialog open={!!schedules} draft={schedules?.draft} onClose={() => setSchedules(null)} connections={connections} />
      <ApprovalCenter connections={connections} />
      <UpdateBanner />
      <ImportDialog
        open={!!importOpen}
        initialPath={typeof importOpen === "string" ? importOpen : null}
        onClose={() => setImportOpen(false)}
        onImported={(saved) => {
          setConnections((cs) => [...cs, ...saved]);
          setImportOpen(false);
          setToast(`Imported ${saved.length} connection${saved.length === 1 ? "" : "s"} — enter passwords on first connect`, "ok");
        }}
      />
      <ConfirmDestructive
        items={confirm?.items ?? null}
        conn={conn}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm) execTab(confirm.tab, confirm.sql);
          setConfirm(null);
        }}
      />
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={(s) => (setAiEnabled(s.enabled && (!!s.model || (s.provider === "local" && !!s.agent))), setInlineAi(s.enabled && !!s.inlineCompletions))}
      />
      <CommandPalette
        open={palette}
        onClose={() => setPalette(false)}
        connections={connections}
        tables={connTables}
        dashboards={dashList.map((d) => ({ label: `Dashboard: ${d.name}`, run: () => openDashboard(d) }))}
        notebooks={nbList.map((n) => ({ label: `Notebook: ${n.name}`, run: () => openNotebook(n) }))}
        extensions={exts
          .filter((x) => x.enabled)
          .flatMap((x) => x.manifest.contributes.panels.map((p) => ({ label: `${x.manifest.name}: ${p.title}`, run: () => openExtPanel(x, p.id) })))}
        actions={{
          newQuery: () => newQuery(),
          openErd,
          openBuilder,
          openCompare,
          importConnections: () => setImportOpen(true),
          splitRight,
          showHistory: () => setHistoryOpen(true),
          showSettings: () => setSettingsOpen(true),
          newConnection: () => setDialog({ open: true, edit: null }),
          openTable,
          selectConnection,
          toggleTheme: () => setDark((d) => !d),
          showMcp: () => setMcpOpen(true),
          showSchedules: () => setSchedules({ draft: null }),
          showActivity: () => setActivityOpen(true),
          showRoles: () => setRolesOpen(true),
          runFile: () => setRunFileOpen(true),
          newWorkspace: () => setDialog({ open: true, edit: null, workspace: true }),
          newNotebook,
          schemaTimeline: () => {
            if (!activeConn) return setToast("Open a connection first");
            const existing = tabs.find((t) => t.kind === "timeline" && t.connId === activeConn);
            if (existing) return selectTab(existing.id);
            addTab({ id: uid(), kind: "timeline", title: "Schema timeline", connId: activeConn, sql: "" });
          },
          toggleMask: () => {
            const a = loadAppearance();
            saveAppearance({ ...a, maskAll: !a.maskAll });
            setToast(a.maskAll ? "Screenshot mode off" : "Screenshot mode on — personal data is masked", "ok");
          },
          showExtensions: () => setExtensionsOpen(true),
          showDashboards: () => setDashboardsOpen(true),
          backup: () => setBackup("backup"),
          restore: () => setBackup("restore"),
        }}
      />

      {toast && (
        <div
          className={cx(
            "animate-pop fixed right-4 bottom-9 z-50 max-w-sm rounded-lg bg-elevated px-3 py-2 text-xs shadow-pop",
            toast.kind === "ok" ? "text-fg" : "text-danger",
          )}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-4">{children}</div>;
}

function StartCard({ icon, label, keys, primary, onClick }: { icon: React.ReactNode; label: string; keys?: string[]; primary?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        "group flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-center transition-colors active:scale-[0.98]",
        primary ? "border-accent/40 bg-accent/5 hover:border-accent/70 hover:bg-accent/10" : "border-line bg-panel/40 hover:border-line-strong hover:bg-hover",
      )}
    >
      <span className={cx("grid size-8 place-items-center rounded-lg", primary ? "bg-accent/15 text-accent" : "bg-hover text-muted group-hover:text-fg")}>{icon}</span>
      <span className="text-[12.5px] font-medium">{label}</span>
      {keys && (
        <span className="flex gap-0.5">
          {keys.map((k) => (
            <Kbd key={k}>{k}</Kbd>
          ))}
        </span>
      )}
    </button>
  );
}

function Shortcuts() {
  const rows: [string, string[]][] = [
    ["Command palette", [mod, "K"]],
    ["New query", [mod, "T"]],
    ["Run query", [mod, "↵"]],
    ["Toggle sidebar", [mod, "B"]],
    ["Query history", [mod, "Y"]],
    ["Ask AI", [mod, "I"]],
    ["Split right", [mod, "\\"]],
  ];
  return (
    <div className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1.5 text-2xs text-muted">
      {rows.map(([label, keys]) => (
        <div key={label} className="contents">
          <span>{label}</span>
          <span className="flex gap-0.5 justify-self-end">
            {keys.map((k) => (
              <Kbd key={k}>{k}</Kbd>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}
