import { Braces, ChevronRight, Database, Eye, Hash, Layers, ListOrdered, Loader2, SquareFunction, Zap, GitCompareArrows, Network, Plus, RefreshCw, Search, Settings2, Table2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import type { ConnectionConfig, DbObject, TableInfo } from "../lib/api";
import { ConnectionSwitcher } from "./ConnectionSwitcher";
import { ContextMenu, type MenuItem } from "./TableActions";
import { Button, cx } from "./ui";


const OBJECT_GROUP: Record<string, { label: string; icon: typeof Braces }> = {
  matview: { label: "Materialized views", icon: Layers },
  function: { label: "Functions", icon: SquareFunction },
  procedure: { label: "Functions", icon: SquareFunction },
  macro: { label: "Macros", icon: SquareFunction },
  trigger: { label: "Triggers", icon: Zap },
  sequence: { label: "Sequences", icon: ListOrdered },
  type: { label: "Types", icon: Hash },
  package: { label: "Packages", icon: Braces },
};
const GROUP_ORDER = ["Materialized views", "Functions", "Packages", "Macros", "Triggers", "Sequences", "Types"];

export type TableMenuAction =
  | "open"
  | "structure"
  | "ddl"
  | "query"
  | "copy-name"
  | "copy-select"
  | "export"
  | "generate"
  | "rename"
  | "duplicate"
  | "truncate"
  | "drop";

export function Sidebar({
  connections,
  activeId,
  tables,
  schemas = [],
  loadingSchemas = [],
  onLoadSchema,
  loadingTables,
  onSelect,
  onEdit,
  onNew,
  onOpenTable,
  onRefresh,
  onImport,
  onErd,
  onCompare,
  onTableMenu,
  onNewTable,
  canEdit = true,
  objects = [],
  onOpenObject,
  connected = {},
  switcherOpen,
  onSwitcherOpen,
}: {
  connected?: Record<string, boolean>;
  switcherOpen: boolean;
  onSwitcherOpen: (o: boolean) => void;
  connections: ConnectionConfig[];
  activeId: string | null;
  tables: TableInfo[];
  /** all schema/database names (for lazy trees where tables load on expand) */
  schemas?: string[];
  /** schemas whose tables are currently being fetched */
  loadingSchemas?: string[];
  /** fetch a schema's tables when it is expanded (lazy loading) */
  onLoadSchema?: (schema: string) => void;
  loadingTables: boolean;
  onSelect: (id: string) => void;
  onEdit: (c: ConnectionConfig) => void;
  onNew: () => void;
  onOpenTable: (t: TableInfo) => void;
  onRefresh: () => void;
  onImport: () => void;
  onErd: () => void;
  onCompare: () => void;
  onTableMenu?: (t: TableInfo, action: TableMenuAction) => void;
  onNewTable?: () => void;
  /** SQL database with DDL (not Redis) */
  canEdit?: boolean;
  objects?: DbObject[];
  onOpenObject?: (o: DbObject) => void;
}) {
  const [filter, setFilter] = useState("");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<{ x: number; y: number; t: TableInfo } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  const menuItems = (t: TableInfo): MenuItem[] => {
    const go = (a: TableMenuAction) => () => onTableMenu?.(t, a);
    const view = t.kind === "view";
    return [
      { label: "Open", hint: "↵", onSelect: go("open") },
      { label: "Structure", onSelect: go("structure") },
      { label: "Show DDL", onSelect: go("ddl") },
      { label: "New query", onSelect: go("query") },
      "separator",
      { label: "Copy name", onSelect: go("copy-name") },
      { label: "Copy SELECT", onSelect: go("copy-select") },
      { label: "Export…", onSelect: go("export") },
      { label: "Generate data…", disabled: !canEdit || view, onSelect: go("generate") },
      "separator",
      { label: "Rename…", disabled: !canEdit, onSelect: go("rename") },
      { label: "Duplicate…", disabled: !canEdit || view, onSelect: go("duplicate") },
      { label: "Truncate…", danger: true, disabled: !canEdit || view, onSelect: go("truncate") },
      { label: view ? "Drop view…" : "Drop table…", danger: true, disabled: !canEdit, onSelect: go("drop") },
    ];
  };
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const grouped = useMemo(() => {
    const f = filter.toLowerCase();
    const g = new Map<string, TableInfo[]>();
    for (const t of tables) {
      if (f && !t.name.toLowerCase().includes(f)) continue;
      g.set(t.schema, [...(g.get(t.schema) ?? []), t]);
    }
    for (const o of objects) if (!g.has(o.schema) && (!f || o.name.toLowerCase().includes(f))) g.set(o.schema, []);
    // Lazy trees: show every schema header even before its tables are fetched.
    if (!f) for (const s of schemas) if (!g.has(s)) g.set(s, []);
    return [...g.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [tables, objects, filter, schemas]);
  const objectsIn = (schema: string) => {
    const f = filter.toLowerCase();
    const m = new Map<string, DbObject[]>();
    for (const o of objects) {
      if (o.schema !== schema || (f && !o.name.toLowerCase().includes(f))) continue;
      const k = OBJECT_GROUP[o.kind]?.label ?? o.kind;
      m.set(k, [...(m.get(k) ?? []), o]);
    }
    return [...m.entries()].sort((a, b) => GROUP_ORDER.indexOf(a[0]) - GROUP_ORDER.indexOf(b[0]));
  };

  // A schema is shown expanded only when the user opened it (or while filtering).
  // With several schemas we start collapsed so connecting doesn't dump every table;
  // a lone schema (e.g. SQLite `main`, one Postgres schema) stays open.
  const isOpen = (schema: string) => (filter ? true : schema in collapsed ? !collapsed[schema] : grouped.length === 1);

  return (
    <aside className="flex h-full w-full flex-col bg-panel">
      <div className="flex items-center gap-0.5 px-1.5 pt-1.5 pb-1">
        <div className="min-w-0 flex-1">
          <ConnectionSwitcher
            connections={connections}
            activeId={activeId}
            connected={connected}
            open={switcherOpen}
            onOpenChange={onSwitcherOpen}
            onSelect={onSelect}
            onEdit={onEdit}
            onNew={onNew}
            onImport={onImport}
          />
        </div>
        {activeId && (
          <Button variant="ghost" size="icon" title="Edit this connection" onClick={() => {
            const c = connections.find((x) => x.id === activeId);
            if (c) onEdit(c);
          }}>
            <Settings2 size={12} />
          </Button>
        )}
      </div>

      {activeId && (
        <>
          <div className="flex items-center gap-0.5 border-b border-line px-1.5 pb-1.5">
            <div className="relative flex-1">
              <Search size={12} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-subtle" />
              <input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter tables"
                spellCheck={false}
                className="h-7 w-full rounded-md border border-line bg-elevated/50 pr-2 pl-6.5 text-xs outline-none transition-colors placeholder:text-subtle hover:border-line-strong focus:border-accent focus:bg-elevated"
              />
            </div>
            {onNewTable && canEdit && (
              <Button variant="ghost" size="icon" onClick={onNewTable} title="New table">
                <Plus size={13} />
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={onCompare} title="Compare schemas">
              <GitCompareArrows size={12} />
            </Button>
            <Button variant="ghost" size="icon" onClick={onErd} title="Diagram (ERD)">
              <Network size={12} />
            </Button>
            <Button variant="ghost" size="icon" onClick={onRefresh} title="Refresh">
              <RefreshCw size={12} className={cx(loadingTables && "animate-spin")} />
            </Button>
          </div>

          <div className="mt-1 flex-1 overflow-y-auto px-1.5 pb-2">
            {loadingTables && tables.length === 0 && (
              <div className="space-y-1.5 px-2 pt-2">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="h-3 animate-pulse rounded bg-hover" style={{ width: `${50 + ((i * 37) % 45)}%` }} />
                ))}
              </div>
            )}
            {grouped.map(([schema, list]) => {
              const showHeader = grouped.length > 1 || schema !== "main";
              const open = isOpen(schema);
              const schemaLoading = loadingSchemas.includes(schema);
              return (
                <div key={schema} className="mb-0.5">
                  {showHeader && (
                    <button
                      onClick={() => {
                        if (!open) onLoadSchema?.(schema);
                        setCollapsed((s) => ({ ...s, [schema]: isOpen(schema) }));
                      }}
                      className={cx(
                        "group/sc flex h-7 w-full items-center gap-1.5 rounded-md px-1.5 text-xs font-medium hover:bg-hover",
                        open ? "text-fg" : "text-fg/70",
                      )}
                    >
                      <ChevronRight size={12} className={cx("shrink-0 text-subtle transition-transform", open && "rotate-90")} />
                      <Database size={12} className={cx("shrink-0", open ? "text-accent" : "text-muted")} />
                      <span className="truncate">{schema}</span>
                      {schemaLoading ? (
                        <Loader2 size={11} className="ml-auto shrink-0 animate-spin text-subtle" />
                      ) : list.length > 0 ? (
                        <span className="ml-auto shrink-0 rounded-full bg-hover px-1.5 text-[10px] tabular-nums text-subtle group-hover/sc:bg-elevated">{list.length}</span>
                      ) : null}
                    </button>
                  )}
                  {open && (
                    <div>
                      {schemaLoading && list.length === 0 && (
                        <div className="flex h-6 items-center gap-2 px-2 text-2xs text-subtle">
                          <Loader2 size={11} className="animate-spin" /> Loading tables…
                        </div>
                      )}
                      {list.map((t) => (
                        <button
                          key={t.schema + "." + t.name}
                          onClick={() => onOpenTable(t)}
                          onContextMenu={(e) => {
                            if (!onTableMenu) return;
                            e.preventDefault();
                            setMenu({ x: e.clientX, y: e.clientY, t });
                          }}
                          className={cx(
                            "flex h-6 w-full items-center gap-2 rounded-md px-2 text-xs text-fg/80 hover:bg-hover hover:text-fg",
                            menu?.t === t && "bg-hover text-fg",
                          )}
                        >
                          {t.kind === "view" ? (
                            <Eye size={12} className="shrink-0 text-accent/70" />
                          ) : (
                            <Table2 size={12} className="shrink-0 text-subtle" />
                          )}
                          <span className="truncate">{t.name}</span>
                        </button>
                      ))}
                      {objectsIn(schema).map(([group, olist]) => {
                        const key = `${schema}\u0000${group}`;
                        const Icon = Object.values(OBJECT_GROUP).find((g) => g.label === group)?.icon ?? Braces;
                        const gopen = !!openGroups[key] || !!filter;
                        return (
                          <div key={key}>
                            <button
                              onClick={() => setOpenGroups((s) => ({ ...s, [key]: !s[key] }))}
                              className="flex h-6 w-full items-center gap-1.5 rounded-md px-1.5 text-2xs font-medium text-muted hover:bg-hover hover:text-fg"
                            >
                              <ChevronRight size={11} className={cx("shrink-0 transition-transform", gopen && "rotate-90")} />
                              <Icon size={11} className="shrink-0 text-subtle" />
                              <span className="truncate">{group}</span>
                              <span className="ml-auto shrink-0 pr-1 text-subtle">{olist.length}</span>
                            </button>
                            {gopen &&
                              olist.map((o) => (
                                <button
                                  key={o.kind + o.name + (o.detail ?? "")}
                                  onClick={() => onOpenObject?.(o)}
                                  title={o.kind === "trigger" ? `${o.name} on ${o.detail ?? ""}` : o.detail ? `${o.name}(${o.detail})` : o.name}
                                  className="flex h-6 w-full items-center gap-2 rounded-md pr-2 pl-6 text-xs text-fg/80 hover:bg-hover hover:text-fg"
                                >
                                  <span className="truncate">{o.name}</span>
                                  {o.kind === "trigger" && o.detail && <span className="ml-auto truncate text-2xs text-subtle">{o.detail}</span>}
                                  {o.kind === "procedure" && <span className="ml-auto text-2xs text-subtle">proc</span>}
                                </button>
                              ))}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems(menu.t)} onClose={closeMenu} />}
    </aside>
  );
}
