"use client";

import { ChevronDown, ChevronRight, Copy, Download, Ellipsis, FileUp, FolderDown, FolderInput, FolderMinus, LoaderCircle, Pencil, Plus, Search, SquarePen, Trash2, X } from "lucide-react";
import { useState } from "react";
import { t } from "@/i18n";
import { Cell } from "@/lib/cell";
import { type Hit, searchDocs } from "@/lib/editor/search";
import { formatCount } from "@/lib/markdown/stats";
import { type Doc, isOwn } from "@/lib/storage/doc-store";
import { templates } from "@/lib/templates";
import { ago } from "@/lib/when";
import { useLocale } from "@/use-locale";
import { Menu, MenuItem, MenuLine, MenuTitle } from "../ui/menu";
import { emptyFolder, foldersOf, moveDocument, newDocument, openDocument, removeDocument, renameDocument, renameFolder } from "./actions";
import { desk, useCell, useDocs, withTyped } from "./desk";
import { leave, leaveAll, making } from "./exports";
import { useNow } from "./use-now";

/** Folders that are closed, for as long as the page is open. */
const closed = new Cell<ReadonlySet<string>>(new Set());

export function Documents() {
  useLocale();
  const { docs, activeId, persistent } = useDocs();
  const [query, setQuery] = useState("");
  const packing = useCell(making) === "all";
  const PackIcon = packing ? LoaderCircle : FolderDown;
  const folders = foldersOf(docs);
  const loose = docs.filter(({ folder }) => !folder);
  const hits = searchDocs(docs, query);
  return (
    <>
      <div className="docs-bar">
        <label className="docs-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="text"
            inputMode="search"
            data-search-field=""
            aria-label={t("Search all documents")}
            placeholder={t("Search all documents")}
            value={query}
            data-user-content=""
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || !query) return;
              // The first Escape empties the field, the next one closes the drawer.
              event.preventDefault();
              event.stopPropagation();
              setQuery("");
            }}
          />
          {query ? (
            <button type="button" className="icon" aria-label={t("Clear search")} onClick={() => setQuery("")}>
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </label>
      </div>
      {query.trim() ? (
        <Hits hits={hits} query={query.trim()} />
      ) : (
        <>
          <div className="docs-new">
            <Menu
              label={t("New document")}
              className="plate-button"
              face={
                <>
                  <Plus size={18} aria-hidden="true" />
                  {t("New document")}
                </>
              }
            >
              <MenuItem icon={<SquarePen size={18} aria-hidden="true" />} onPick={() => newDocument()}>
                {t("Empty document")}
              </MenuItem>
              <MenuLine />
              <MenuTitle>{t("Start with a template")}</MenuTitle>
              {templates.map(({ id, title, make }) => (
                <MenuItem key={id} onPick={() => newDocument({ content: make() })}>
                  {t(title)}
                </MenuItem>
              ))}
            </Menu>
            <button type="button" className="plate-button" onClick={() => desk.pick.get().files()}>
              <FileUp size={18} aria-hidden="true" />
              {t("Open a file")}
            </button>
          </div>
          <List docs={loose} activeId={activeId} />
          {folders.map((folder) => (
            <Folder key={folder} name={folder} docs={docs.filter((doc) => doc.folder === folder)} activeId={activeId} />
          ))}
          <p className="drawer-note">{persistent ? t("Saved in this browser only. Export anything you want to keep elsewhere.") : t("This browser is blocking storage, so documents will be lost when the tab closes. Export your work.")}</p>
          {docs.some(isOwn) ? (
            <div className="docs-end">
              <button type="button" className="plate-button" onClick={() => void leaveAll()}>
                <PackIcon size={18} className={packing ? "spin" : undefined} aria-hidden="true" />
                <span>
                  {t("Download all documents")}
                  <small>{t("One ZIP file that opens here again")}</small>
                </span>
              </button>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}

function List({ docs, activeId }: { docs: readonly Doc[]; activeId: string | null }) {
  const language = useLocale();
  const now = useNow();
  return (
    <ul className="docs">
      {docs.map((doc) => (
        <li key={doc.id} className="doc" data-active={doc.id === activeId || undefined}>
          <button type="button" className="doc-open" aria-current={doc.id === activeId ? "true" : undefined} onClick={() => openDocument(doc.id)}>
            <span className="doc-title" data-user-content="">
              {doc.title}
            </span>
            <small translate="no">{ago(doc.updatedAt, now, language)}</small>
          </button>
          <Menu label={t("Actions for {title}", { title: doc.title })} tip={t("More")} className="icon doc-more" align="end" face={<Ellipsis size={18} aria-hidden="true" />}>
            <MenuItem icon={<Pencil size={18} aria-hidden="true" />} onPick={() => renameDocument(doc.id)}>
              {t("Rename")}
            </MenuItem>
            <MenuItem icon={<Copy size={18} aria-hidden="true" />} onPick={() => void desk.store.duplicate(doc.id)}>
              {t("Duplicate")}
            </MenuItem>
            <MenuItem icon={<FolderInput size={18} aria-hidden="true" />} onPick={() => moveDocument(doc.id)}>
              {t("Move to a folder")}
            </MenuItem>
            <MenuItem
              icon={<Download size={18} aria-hidden="true" />}
              onPick={() => void leave("markdown", doc)}
            >
              {t("Download Markdown")}
            </MenuItem>
            <MenuLine />
            <MenuItem icon={<Trash2 size={18} aria-hidden="true" />} tone="bad" onPick={() => void removeDocument(doc.id)}>
              {t("Delete")}
            </MenuItem>
          </Menu>
        </li>
      ))}
    </ul>
  );
}

function Folder({ name, docs, activeId }: { name: string; docs: readonly Doc[]; activeId: string | null }) {
  const language = useLocale();
  const shut = useCell(closed).has(name);
  const toggle = () => {
    const next = new Set(closed.get());
    if (!next.delete(name)) next.add(name);
    closed.set(next);
  };
  return (
    <section className="folder">
      <h3>
        <button type="button" aria-expanded={!shut} onClick={toggle}>
          {shut ? <ChevronRight size={17} aria-hidden="true" className="turn" /> : <ChevronDown size={17} aria-hidden="true" />}
          <span data-user-content="">{name}</span>
          <small translate="no">{docs.length.toLocaleString(language)}</small>
        </button>
        <Menu label={t("Actions for {title}", { title: name })} tip={t("More")} className="icon doc-more" align="end" face={<Ellipsis size={18} aria-hidden="true" />}>
          <MenuItem icon={<Plus size={18} aria-hidden="true" />} onPick={() => newDocument({ folder: name })}>
            {t("New document here")}
          </MenuItem>
          <MenuItem icon={<Pencil size={18} aria-hidden="true" />} onPick={() => renameFolder(name)}>
            {t("Rename the folder")}
          </MenuItem>
          <MenuItem icon={<FolderMinus size={18} aria-hidden="true" />} note={t("Its documents stay.")} onPick={() => emptyFolder(name)}>
            {t("Remove the folder")}
          </MenuItem>
        </Menu>
      </h3>
      {shut ? null : <List docs={docs} activeId={activeId} />}
    </section>
  );
}

function Hits({ hits, query }: { hits: readonly Hit[]; query: string }) {
  if (hits.length === 0) {
    return (
      <p className="drawer-empty" role="status">
        {t("No document contains “{query}”.", { query })}
      </p>
    );
  }
  return (
    <ul className="docs" aria-label={t("Search results")}>
      {hits.map(({ doc, count, before, match, after }) => (
        <li key={doc.id} className="doc">
          <button
            type="button"
            className="doc-open"
            onClick={() => {
              openDocument(doc.id);
              if (count > 0) withTyped(() => desk.finder.openWith(query));
            }}
          >
            <span className="doc-title" data-user-content="">
              {doc.title}
            </span>
            {match ? (
              <span className="doc-hit" data-user-content="">
                {before}
                <mark>{match}</mark>
                {after}
              </span>
            ) : null}
            {count > 0 ? <small translate="no">{formatCount(count, "{count} match", "{count} matches")}</small> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}
