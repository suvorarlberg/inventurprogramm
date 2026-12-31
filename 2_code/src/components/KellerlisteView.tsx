import React, { useState, useMemo } from 'react';
import {
  ClipboardPen,
  Plus,
  Minus,
  Trash2,
  Check,
  Copy,
  Search,
  FolderPlus,
  CheckSquare,
  Square,
  ArrowUpRight,
  AlertTriangle,
  CheckCircle2,
  User,
  Calendar,
  Clock,
  RotateCcw,
} from 'lucide-react';
import {
  AppSettings,
  BookingMode,
  CartEntry,
  CategoryId,
  InventoryItem,
  InventoryTransaction,
  KellerlisteItem,
  KellerlisteProject,
} from '../types';
import { CATEGORIES } from '../data/defaultData';
import {
  findShortage,
  findShortages,
  Shortage,
  shortageReasons,
  updateReservation,
} from '../logic/reservations';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';
import { useDelayedSearch } from '../hooks/useDelayedSearch';
import { SearchInput } from './ui/SearchInput';
import {
  formatEnteredAmount,
  formatExpiryDate,
  formatGermanNumber,
  formatStockDisplay,
  getDaysUntilExpiry,
  getExpiryStatus,
  pluralizeUnit,
  roundStock,
} from '../utils/units';

interface KellerlisteViewProps {
  items: InventoryItem[];
  transactions: InventoryTransaction[];
  settings: AppSettings;
  currentUserName: string;
  onUpdateProjectLists: (nextLists: KellerlisteProject[]) => void;
  onExecuteBookingFromList: (params: {
    mode: BookingMode;
    entries: CartEntry[];
    personName?: string;
    eventName?: string;
    note?: string;
  }) => void;
}

export const KellerlisteView: React.FC<KellerlisteViewProps> = ({
  items,
  transactions,
  settings,
  currentUserName,
  onUpdateProjectLists,
  onExecuteBookingFromList,
}) => {
  const projectLists = useMemo(
    () => (Array.isArray(settings.projectLists) ? settings.projectLists : []),
    [settings.projectLists],
  );

  const activeCategories = settings.categories?.length ? settings.categories : CATEGORIES;

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    () => projectLists[0]?.id || null,
  );
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectNote, setNewProjectNote] = useState('');

  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const search = useDelayedSearch();
  const searchQuery = search.query;
  const [unitPreference, setUnitPreference] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shortages, setShortages] = useState<Shortage[]>([]);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const activeProject = useMemo(
    () => projectLists.find((p) => p.id === selectedProjectId) || projectLists[0] || null,
    [projectLists, selectedProjectId],
  );

  function showBanner(msg: string) {
    setBannerMsg(msg);
    setTimeout(() => {
      setBannerMsg((prev) => (prev === msg ? null : prev));
    }, 4500);
  }

  function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = newProjectName.trim();
    if (!cleanName) return;

    const now = new Date().toISOString();
    const newProj: KellerlisteProject = {
      id: `proj-${Date.now()}`,
      name: cleanName,
      createdBy: currentUserName,
      createdAt: now,
      updatedAt: now,
      note: newProjectNote.trim() || undefined,
      status: 'planned',
      items: [],
    };

    const nextLists = [newProj, ...projectLists];
    onUpdateProjectLists(nextLists);
    setSelectedProjectId(newProj.id);
    setNewProjectName('');
    setNewProjectNote('');
    showBanner(
      `Kellerliste / Projekt „${cleanName}“ wurde angelegt! Du kannst jetzt Artikel hinzufügen.`,
    );
  }

  function handleDeleteProject(projId: string) {
    const target = projectLists.find((p) => p.id === projId);
    if (!target) return;
    if (!window.confirm(`Soll die Kellerliste „${target.name}“ wirklich gelöscht werden?`)) {
      return;
    }
    const nextLists = projectLists.filter((p) => p.id !== projId);
    onUpdateProjectLists(nextLists);
    if (selectedProjectId === projId) {
      setSelectedProjectId(nextLists[0]?.id || null);
    }
    showBanner(`Kellerliste „${target.name}“ wurde gelöscht.`);
  }

  function getSelectedUnit(item: InventoryItem): string {
    if (unitPreference[item.id]) return unitPreference[item.id];
    const existingLine = activeProject?.items.find((l) => l.itemId === item.id);
    return existingLine?.unit || item.unit;
  }

  function updateProjectItemAmount(item: InventoryItem, nextAmount: number, unitOverride?: string) {
    if (!activeProject) return;
    const unit = unitOverride || getSelectedUnit(item);
    const clamped = roundStock(Math.max(0, nextAmount));

    let nextItems: KellerlisteItem[];
    if (clamped <= 0) {
      nextItems = activeProject.items.filter((l) => l.itemId !== item.id);
    } else {
      const existing = activeProject.items.find((l) => l.itemId === item.id);
      const line: KellerlisteItem = {
        ...(existing || { itemId: item.id, checked: false }),
        itemName: item.name,
        amount: clamped,
        unit,
      };
      line.reservations = updateReservation(
        projectLists,
        activeProject,
        item,
        line,
        new Date().toISOString(),
      );
      nextItems = existing
        ? activeProject.items.map((l) => (l.itemId === item.id ? line : l))
        : [...activeProject.items, line];
    }

    const updatedProject: KellerlisteProject = {
      ...activeProject,
      updatedAt: new Date().toISOString(),
      items: nextItems,
    };

    onUpdateProjectLists(projectLists.map((p) => (p.id === activeProject.id ? updatedProject : p)));
  }

  function handleToggleCheckItem(itemId: string) {
    if (!activeProject) return;
    const updatedProject: KellerlisteProject = {
      ...activeProject,
      updatedAt: new Date().toISOString(),
      items: activeProject.items.map((l) =>
        l.itemId === itemId ? { ...l, checked: !l.checked } : l,
      ),
    };
    onUpdateProjectLists(projectLists.map((p) => (p.id === activeProject.id ? updatedProject : p)));
  }

  function handleUnitSwitch(item: InventoryItem, newUnit: string) {
    setUnitPreference((prev) => ({ ...prev, [item.id]: newUnit }));
    const existing = activeProject?.items.find((l) => l.itemId === item.id);
    if (existing) {
      updateProjectItemAmount(item, existing.amount, newUnit);
    }
  }

  function handleCopyProjectList(proj: KellerlisteProject) {
    if (proj.items.length === 0) return;
    const lines = proj.items.map((line) => {
      const checkMark = line.checked ? '☑' : '☐';
      return `${checkMark} ${formatGermanNumber(line.amount)} ${pluralizeUnit(
        line.unit,
        line.amount,
      )} ${line.itemName}`;
    });
    const text = `📋 Kellerliste – ${proj.name} (Erstellt von ${proj.createdBy}):\n${lines.join('\n')}`;
    navigator.clipboard.writeText(text);
    setCopiedId(proj.id);
    setTimeout(() => setCopiedId(null), 3000);
  }

  function handleConvertListToWithdrawal(proj: KellerlisteProject) {
    // Schon ausgebucht: ein zweites Mal geht erst, wenn die Liste wieder auf „geplant“ steht
    if (proj.items.length === 0 || proj.status === 'booked') return;

    // Reserviert, ausgebucht oder zu wenig da: Dann wird nichts gebucht, und der Grund steht da
    const blocked = findShortages(proj, items, projectLists, transactions);
    if (blocked.length > 0) {
      setShortages(blocked);
      return;
    }

    const validEntries: CartEntry[] = proj.items
      .filter((line) => items.some((i) => i.id === line.itemId))
      .map(({ itemId, amount, unit }) => ({ itemId, amount, unit }));

    if (validEntries.length === 0) {
      showBanner('Die Artikel auf dieser Kellerliste gibt es im Inventar nicht mehr.');
      return;
    }

    if (
      !window.confirm(
        `Soll die Kellerliste „${proj.name}“ (${validEntries.length} Positionen) jetzt tatsächlich als Entnahme aus dem Keller ausgebucht werden?`,
      )
    ) {
      return;
    }

    onExecuteBookingFromList({
      mode: 'withdraw',
      entries: validEntries,
      personName: currentUserName,
      eventName: proj.name,
      note: proj.note
        ? `Aus Kellerliste übernommen: ${proj.note}`
        : `Aus Kellerliste „${proj.name}“ ausgebucht`,
    });

    const updatedProject: KellerlisteProject = {
      ...proj,
      status: 'booked',
      updatedAt: new Date().toISOString(),
    };
    onUpdateProjectLists(projectLists.map((p) => (p.id === proj.id ? updatedProject : p)));
    showBanner(
      `Kellerliste „${proj.name}“ wurde erfolgreich als Entnahme auf deinen Namen (${currentUserName}) ausgebucht!`,
    );
  }

  /** Eine ausgebuchte Liste wieder planen, z. B. nachdem die Entnahme rückgängig gemacht wurde */
  function handleReplanProject(proj: KellerlisteProject) {
    if (
      !window.confirm(
        `Die Kellerliste „${proj.name}“ wurde schon ausgebucht. Soll sie wieder als geplant gelten? Dann reserviert sie ihre Artikel neu und lässt sich noch einmal ausbuchen.`,
      )
    ) {
      return;
    }
    const updatedProject: KellerlisteProject = {
      ...proj,
      status: 'planned',
      updatedAt: new Date().toISOString(),
    };
    onUpdateProjectLists(projectLists.map((p) => (p.id === proj.id ? updatedProject : p)));
    showBanner(`Kellerliste „${proj.name}“ ist wieder geplant.`);
  }

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = item.name.toLowerCase().includes(q);
        const matchLoc = (item.location || '').toLowerCase().includes(q);
        const matchAlias = (item.aliases || []).some((a) => a.toLowerCase().includes(q));
        return matchName || matchLoc || matchAlias;
      }
      return true;
    });
  }, [items, selectedCategory, searchQuery]);

  return (
    <div className="space-y-5 pb-24">
      {shortages.length > 0 && (
        <Modal
          title="Ausbuchen nicht möglich"
          icon={<AlertTriangle className="h-6 w-6 text-no" />}
          maxWidth="md"
          onClose={() => setShortages([])}
          footer={
            <Button variant="primary" onClick={() => setShortages([])}>
              Verstanden
            </Button>
          }
        >
          <div className="flex flex-col gap-4">
            <p>Es wurde nichts ausgebucht, weil diese Artikel nicht verfügbar sind:</p>
            <ul className="flex flex-col gap-3">
              {shortages.map((shortage) => (
                <li key={shortage.item.id} className="rounded-lg border border-no px-3.5 py-3">
                  <strong>{shortage.item.name}</strong>
                  <p className="text-[15px] text-muted">
                    Gebraucht: {formatStockDisplay(shortage.item, shortage.needed).primaryText},
                    verfügbar: {formatStockDisplay(shortage.item, shortage.available).primaryText}
                  </p>
                  {shortageReasons(shortage).map((reason, index) => (
                    <p key={index} className="text-[15px] text-no">
                      {reason}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
            <p className="text-[15px] text-muted">
              Ändere die Menge auf dieser Liste oder kläre es mit der anderen Person.
            </p>
          </div>
        </Modal>
      )}
      {bannerMsg && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-accent-500/20 border border-ok text-ok">
          <CheckCircle2 className="w-5 h-5 text-ok shrink-0" />
          <span className="text-sm font-medium">{bannerMsg}</span>
        </div>
      )}

      {/* 1. Kopf-Box: Erklärung & Neues Projekt / Kellerliste anlegen */}
      <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-fg text-base sm:text-lg flex items-center gap-2">
              <ClipboardPen className="w-5 h-5 text-fg" />
              <span>Kellerliste (Projekt-Planung ohne sofortiges Ausbuchen)</span>
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Lege hier ein Projekt an und notiere alle benötigten Inventarstücke und Stückzahlen.{' '}
              <strong className="text-fg">
                Die Artikel sind damit für dieses Projekt reserviert, aber noch nicht ausgebucht.
              </strong>
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-page border border-line text-xs text-fg self-start sm:self-auto shrink-0">
            <User className="w-3.5 h-3.5 text-fg" />
            <span>
              Angemeldet als: <strong className="text-fg">{currentUserName}</strong>
            </span>
          </div>
        </div>

        {/* Formular: Neues Projekt anlegen */}
        <form
          onSubmit={handleCreateProject}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-line"
        >
          <div className="sm:col-span-5 relative">
            <Calendar className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="Neues Projekt (z. B. Sommerfest, Klausur, Standaktion)..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-page border border-control focus:border-fg focus:outline-none text-xs sm:text-sm text-fg"
            />
          </div>
          <div className="sm:col-span-4">
            <input
              type="text"
              value={newProjectNote}
              onChange={(e) => setNewProjectNote(e.target.value)}
              placeholder="Optionale Notiz / Datum..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-page border border-control focus:border-fg focus:outline-none text-xs sm:text-sm text-fg"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={!newProjectName.trim()}
              className="w-full h-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-accent-500 hover:bg-accent-400 disabled:opacity-40 text-on-accent font-bold text-xs sm:text-sm cursor-pointer"
            >
              <FolderPlus className="w-4 h-4 stroke-[2.5]" />
              <span>Projekt anlegen</span>
            </button>
          </div>
        </form>

        {/* Projekt-Auswahl-Tabs falls Projekte vorhanden */}
        {projectLists.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-line">
            <span className="text-xs font-semibold text-muted block">
              Gespeicherte Kellerlisten / Projekte ({projectLists.length}):
            </span>
            <div className="flex flex-wrap gap-2">
              {projectLists.map((proj) => {
                const isSelected = activeProject?.id === proj.id;
                return (
                  <div
                    key={proj.id}
                    onClick={() => setSelectedProjectId(proj.id)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs sm:text-sm font-medium transition cursor-pointer ${
                      isSelected
                        ? 'bg-accent-500/20 border-accent-500 text-fg'
                        : 'bg-page border-line text-fg hover:border-control'
                    }`}
                  >
                    <span className="font-semibold">{proj.name}</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-raised text-fg text-[11px] font-bold">
                      {proj.items.length}
                    </span>
                    {proj.status === 'booked' && (
                      <span className="px-1.5 py-0.5 rounded-full bg-accent-500/20 text-ok text-[10px] font-semibold">
                        Ausgebucht
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Falls noch kein Projekt existiert */}
      {!activeProject ? (
        <div className="bg-panel border border-line rounded-lg p-8 text-center space-y-2">
          <ClipboardPen className="w-10 h-10 text-fg mx-auto" />
          <h3 className="font-bold text-fg text-base">Noch keine Kellerliste angelegt</h3>
          <p className="text-xs text-muted max-w-md mx-auto">
            Gib oben einfach einen Projektnamen ein und klicke auf „Projekt anlegen“, um eine neue
            Kellerliste mit allen benötigten Inventarstücken zusammenzustellen.
          </p>
        </div>
      ) : (
        <>
          {/* 2. Aktives Projekt: Eingetragene Inventarstücke auf der Kellerliste */}
          <div className="bg-panel border border-control rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-fg text-base sm:text-lg">
                    📋 Projekt: {activeProject.name}
                  </h3>
                  {activeProject.status === 'booked' ? (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-accent-500/20 text-ok border border-ok font-semibold">
                      Ausgebucht
                    </span>
                  ) : (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-warn/15 text-warn border border-warn font-semibold">
                      Geplant – noch nicht ausgebucht
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted mt-0.5">
                  Erstellt von <strong className="text-fg">{activeProject.createdBy}</strong> am{' '}
                  {new Date(activeProject.createdAt).toLocaleDateString('de-DE')}
                  {activeProject.note ? ` • Notiz: ${activeProject.note}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeProject.items.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCopyProjectList(activeProject)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-raised hover:bg-raised text-xs font-semibold text-fg border border-control cursor-pointer"
                    >
                      {copiedId === activeProject.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-ok" />
                          <span className="text-ok">Kopiert!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-fg" />
                          <span>Liste kopieren</span>
                        </>
                      )}
                    </button>

                    {activeProject.status === 'booked' ? (
                      <button
                        type="button"
                        onClick={() => handleReplanProject(activeProject)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-raised text-xs font-semibold text-fg border border-control cursor-pointer"
                        title="Zum Beispiel, wenn die Entnahme im Logbuch rückgängig gemacht wurde"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Wieder planen</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleConvertListToWithdrawal(activeProject)}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-no hover:bg-no/90 text-on-accent text-xs font-bold cursor-pointer"
                        title="Wenn das Projekt stattfindet, kannst du alle Positionen dieser Liste hiermit direkt aus dem Keller ausbuchen"
                      >
                        <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
                        <span>Jetzt aus Keller entnehmen (Ausbuchen)</span>
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => handleDeleteProject(activeProject.id)}
                  className="p-2 rounded-lg bg-raised hover:bg-no/20 text-muted hover:text-no border border-control cursor-pointer"
                  title="Projekt löschen"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activeProject.items.length === 0 ? (
              <p className="text-xs text-muted py-2">
                Diese Kellerliste ist noch leer. Wähle unten aus dem Inventar die benötigten Artikel
                und Stückzahlen aus!
              </p>
            ) : (
              <div className="space-y-2">
                {activeProject.items.map((line) => {
                  const catalogItem = items.find((i) => i.id === line.itemId);
                  // Bei einer schon ausgebuchten Liste ist ein fehlender Bestand kein Hinweis wert
                  const shortage =
                    catalogItem && activeProject.status === 'planned'
                      ? findShortage(activeProject, line, catalogItem, projectLists, transactions)
                      : null;

                  return (
                    <div
                      key={line.itemId}
                      className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition ${
                        line.checked ? 'bg-page border-ok' : 'bg-page border-line'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggleCheckItem(line.itemId)}
                          className="text-fg hover:text-fg shrink-0 cursor-pointer"
                          title="Als gerichtet / überprüft abhaken"
                        >
                          {line.checked ? (
                            <CheckSquare className="w-5 h-5 text-ok" />
                          ) : (
                            <Square className="w-5 h-5 text-muted" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`font-bold text-sm ${
                                line.checked ? 'line-through text-muted' : 'text-fg'
                              }`}
                            >
                              {formatEnteredAmount(line.amount, line.unit)} {line.itemName}
                            </span>
                            {shortage &&
                              shortageReasons(shortage).map((reason, index) => (
                                <span
                                  key={index}
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-warn/20 text-warn border border-warn"
                                >
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  {reason}
                                </span>
                              ))}
                          </div>
                          {catalogItem && (
                            <span className="text-[11px] text-muted block">
                              Aktuell im Keller lagernd:{' '}
                              <strong className="text-ok">
                                {formatStockDisplay(catalogItem).primaryText}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>

                      {catalogItem && (
                        <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateProjectItemAmount(catalogItem, line.amount - 1, line.unit)
                            }
                            className="w-8 h-8 rounded-lg bg-raised hover:bg-raised flex items-center justify-center text-fg cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 py-1 rounded-lg bg-panel border border-control text-xs font-bold text-fg min-w-[70px] text-center">
                            {formatEnteredAmount(line.amount, line.unit)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateProjectItemAmount(catalogItem, line.amount + 1, line.unit)
                            }
                            className="w-8 h-8 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent flex items-center justify-center font-bold cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateProjectItemAmount(catalogItem, 0, line.unit)}
                            className="p-1.5 rounded-lg text-muted hover:text-no cursor-pointer"
                            title="Von der Liste entfernen"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Inventar-Auswahl zum Hinzufügen zur Kellerliste */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                <button
                  onClick={() => setSelectedCategory('all')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    selectedCategory === 'all'
                      ? 'bg-accent-500 text-on-accent'
                      : 'bg-panel text-fg border border-line hover:bg-raised'
                  }`}
                >
                  Alle ({items.length})
                </button>
                {activeCategories.map((cat) => {
                  const count = items.filter((i) => i.category === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                        selectedCategory === cat.id
                          ? 'bg-accent-500 text-on-accent'
                          : 'bg-panel text-fg border border-line hover:bg-raised'
                      }`}
                    >
                      {cat.shortLabel || cat.label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <SearchInput
                  key={search.revision}
                  initialText={search.query}
                  onType={search.type}
                  placeholder="Artikel suchen, um ihn zur Kellerliste hinzuzufügen..."
                  className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-panel border border-line focus:border-fg focus:outline-none text-xs sm:text-sm text-fg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredItems.map((item) => {
                const stockDisplay = formatStockDisplay(item);
                const selectedUnit = getSelectedUnit(item);
                const existingLine = activeProject.items.find((l) => l.itemId === item.id);
                const inListAmount = existingLine?.amount || 0;
                const isSubUnitActive =
                  Boolean(item.subUnit) &&
                  selectedUnit.toLowerCase() === item.subUnit!.toLowerCase();

                return (
                  <div
                    key={item.id}
                    className={`rounded-lg border p-3.5 transition flex flex-col justify-between gap-3 ${
                      inListAmount > 0
                        ? 'bg-panel border-control'
                        : 'bg-panel border-line hover:border-control'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="font-bold text-fg text-sm sm:text-base leading-snug">
                            {item.name}
                          </h4>
                          {item.expiryDate &&
                            (() => {
                              const status = getExpiryStatus(item.expiryDate);
                              const formatted = formatExpiryDate(item.expiryDate);
                              const days = getDaysUntilExpiry(item.expiryDate);
                              if (status === 'expired') {
                                return (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-no/20 text-no border border-no">
                                    <AlertTriangle className="w-3 h-3 text-no" />
                                    MHD abgelaufen ({formatted})
                                  </span>
                                );
                              }
                              if (status === 'warning') {
                                return (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-warn/20 text-warn border border-warn">
                                    <Clock className="w-3 h-3 text-warn" />
                                    MHD{' '}
                                    {days === 0
                                      ? 'heute'
                                      : days === 1
                                        ? 'morgen'
                                        : `in ${days} T.`}{' '}
                                    ({formatted})
                                  </span>
                                );
                              }
                              return (
                                <span className="inline-flex items-center gap-1 text-[10px] text-fg px-2 py-0.5 rounded-full bg-panel border border-control">
                                  <Calendar className="w-3 h-3 text-muted" />
                                  MHD: {formatted}
                                </span>
                              );
                            })()}
                        </div>
                        <span className="text-[11px] text-muted">
                          Aktuell im Keller:{' '}
                          <strong className="text-ok">{stockDisplay.primaryText}</strong>
                        </span>
                      </div>
                      {inListAmount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-accent-500/20 border border-control text-fg text-xs font-bold">
                          Auf Liste: {formatEnteredAmount(inListAmount, selectedUnit)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
                      {item.subUnit && item.subUnitsPerUnit ? (
                        <div className="flex items-center bg-page p-0.5 rounded-lg border border-line text-xs">
                          <button
                            type="button"
                            onClick={() => handleUnitSwitch(item, item.unit)}
                            className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                              !isSubUnitActive
                                ? 'bg-accent-500 text-on-accent font-semibold'
                                : 'text-muted hover:text-fg'
                            }`}
                          >
                            {item.unit} ({item.subUnitsPerUnit})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUnitSwitch(item, item.subUnit!)}
                            className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                              isSubUnitActive
                                ? 'bg-accent-500 text-on-accent font-semibold'
                                : 'text-muted hover:text-fg'
                            }`}
                          >
                            Einzel-{item.subUnit}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted">
                          Einheit: <strong className="text-fg">{item.unit}</strong>
                        </span>
                      )}

                      <div className="flex items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          onClick={() =>
                            updateProjectItemAmount(item, inListAmount - 1, selectedUnit)
                          }
                          disabled={inListAmount <= 0}
                          className="w-9 h-9 rounded-lg bg-raised hover:bg-raised disabled:opacity-30 flex items-center justify-center text-fg font-bold transition cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>

                        <input
                          type="text"
                          inputMode="decimal"
                          value={inListAmount > 0 ? formatGermanNumber(inListAmount) : ''}
                          placeholder="0"
                          // Alles markieren: Wer erst löscht, verliert sonst die Reservierung
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const parsed = parseFloat(e.target.value.replace(',', '.'));
                            updateProjectItemAmount(item, isNaN(parsed) ? 0 : parsed, selectedUnit);
                          }}
                          className={`w-14 h-9 text-center rounded-lg border font-bold text-sm focus:outline-none ${
                            inListAmount > 0
                              ? 'bg-accent-500/15 border-accent-500 text-fg'
                              : 'bg-page border-line text-muted'
                          }`}
                        />

                        {item.allowFractions && !isSubUnitActive && (
                          <button
                            type="button"
                            onClick={() =>
                              updateProjectItemAmount(item, inListAmount + 0.5, selectedUnit)
                            }
                            className="h-9 px-2.5 rounded-lg bg-raised hover:bg-raised text-fg font-semibold text-xs transition cursor-pointer"
                          >
                            +½
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            updateProjectItemAmount(item, inListAmount + 1, selectedUnit)
                          }
                          className="w-9 h-9 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent flex items-center justify-center font-bold transition cursor-pointer"
                        >
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
