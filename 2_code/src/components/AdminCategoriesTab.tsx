import React, { useState } from 'react';
import { Plus, Trash2, FolderPlus, Pencil } from 'lucide-react';
import type { CategoryInfo } from '../types';
import { describePreset } from '../logic/categories';
import type { AdminState } from './AdminView.state';
import { CategoryEditModal } from './CategoryEditModal';
import { Button } from './ui/Button';

/** Kategorien anlegen, bearbeiten und leere löschen. Früher stand das über dem Artikel-Formular. */
export const AdminCategoriesTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    activeCategories,
    handleCreateCategory,
    handleDeleteCategory,
    handleEditCategory,
    items,
    newCategoryName,
    newCategoryReturnable,
    newCategoryShort,
    setNewCategoryName,
    setNewCategoryReturnable,
    setNewCategoryShort,
  } = s;
  const [editing, setEditing] = useState<CategoryInfo | null>(null);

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

        {/* Vorhandene Kategorien */}
        <ul className="divide-y divide-line rounded-lg border border-line">
          {activeCategories.map((cat) => {
            const count = items.filter((i) => i.category === cat.id).length;
            return (
              <li key={cat.id} className="flex items-center gap-2 py-1.5 pr-1.5 pl-3.5">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-fg wrap-anywhere">{cat.label}</p>
                  <p className="text-xs text-muted">
                    {count} Artikel · {describePreset(cat)}
                  </p>
                </div>
                {count === 0 && activeCategories.length > 1 && (
                  <Button
                    variant="quiet"
                    className="px-2.5"
                    aria-label={`Kategorie „${cat.label}“ löschen`}
                    title="Leere Kategorie löschen"
                    onClick={() => handleDeleteCategory(cat.id)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
                <Button
                  variant="quiet"
                  className="px-2.5"
                  aria-label={`Kategorie „${cat.label}“ bearbeiten`}
                  title="Kategorie bearbeiten"
                  onClick={() => setEditing(cat)}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>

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
      {editing && (
        <CategoryEditModal
          category={editing}
          onSave={(edit) => handleEditCategory(editing.id, edit)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};
