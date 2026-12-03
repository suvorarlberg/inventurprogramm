import React from 'react';
import { Plus, Trash2, FolderPlus, Tag } from 'lucide-react';
import type { AdminState } from './AdminView.state';

/** Kategorien anlegen und leere löschen. Früher stand das über dem Artikel-Formular. */
export const AdminCategoriesTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    activeCategories,
    handleCreateCategory,
    handleDeleteCategory,
    items,
    newCategoryName,
    newCategoryReturnable,
    newCategoryShort,
    setNewCategoryName,
    setNewCategoryReturnable,
    setNewCategoryShort,
  } = s;

  return (
    <div className="space-y-5 no-print">
      <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-fg text-base flex items-center gap-2">
              <FolderPlus className="w-5 h-5 text-fg" />
              <span>Kategorien verwalten ({activeCategories.length})</span>
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Lege eigene Kategorien für euren Vereinskeller an (z. B. „Deko & Festzelt“,
              „Putzkammer“, „Jugendabteilung“). Diese erscheinen sofort als Filter in der
              Klick-Liste.
            </p>
          </div>
        </div>

        {/* Vorhandene Kategorien als Chips */}
        <div className="flex flex-wrap gap-2">
          {activeCategories.map((cat) => {
            const count = items.filter((i) => i.category === cat.id).length;
            return (
              <div
                key={cat.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-page border border-line text-xs"
              >
                <Tag className="w-3.5 h-3.5 text-fg" />
                <span className="font-semibold text-fg">{cat.label}</span>
                <span className="text-muted">({count} Artikel)</span>
                {cat.defaultReturnable && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-accent-500/15 text-fg">
                    Leihgeräte
                  </span>
                )}
                {count === 0 && activeCategories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    className="text-muted hover:text-no ml-1 cursor-pointer"
                    title="Leere Kategorie löschen"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Formular: Neue Kategorie anlegen */}
        <form
          onSubmit={handleCreateCategory}
          className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5 pt-2 border-t border-line"
        >
          <div className="flex-1">
            <label className="block text-xs text-fg mb-1">Name der neuen Kategorie *</label>
            <input
              type="text"
              required
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="z. B. Deko & Partybedarf, Grillzubehör, Reinigung..."
              className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
            />
          </div>

          <div className="sm:w-44">
            <label className="block text-xs text-fg mb-1">Kurzname für Tab (optional)</label>
            <input
              type="text"
              value={newCategoryShort}
              onChange={(e) => setNewCategoryShort(e.target.value)}
              placeholder="z. B. Deko & Party"
              className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
            />
          </div>

          <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-page border border-line text-xs text-fg cursor-pointer h-[38px]">
            <input
              type="checkbox"
              checked={newCategoryReturnable}
              onChange={(e) => setNewCategoryReturnable(e.target.checked)}
              className="rounded accent-accent-500"
            />
            <span>Leihgeräte (Rückgabe)</span>
          </label>

          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm h-[38px] cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Kategorie anlegen</span>
          </button>
        </form>
      </div>
    </div>
  );
};
