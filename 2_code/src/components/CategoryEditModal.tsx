import React, { useState } from 'react';
import type { CategoryInfo } from '../types';
import { categoryToEdit, isBeverageCategory, type CategoryEdit } from '../logic/categories';
import { Button } from './ui/Button';
import { Field, fieldClass, Notice } from './ui/Field';
import { Modal } from './ui/Modal';

const SWITCHES: { key: 'isReturnable' | 'requiresExpiryDate' | 'allowFractions'; label: string }[] =
  [
    { key: 'isReturnable', label: 'Leihgeräte (müssen zurück)' },
    { key: 'requiresExpiryDate', label: 'Ablaufdatum (MHD) abfragen' },
    { key: 'allowFractions', label: 'Teilmengen erlauben (z. B. 0,5)' },
  ];

/** Fenster zum Umbenennen einer Kategorie und Ändern ihrer Vorgaben */
export const CategoryEditModal: React.FC<{
  category: CategoryInfo;
  /** Gibt den Grund zurück, wenn das Speichern nicht geht */
  onSave: (edit: CategoryEdit) => string | null;
  onClose: () => void;
}> = ({ category, onSave, onClose }) => {
  const [edit, setEdit] = useState(() => categoryToEdit(category));
  const [error, setError] = useState<string | null>(null);
  const change = (part: Partial<CategoryEdit>) => setEdit((prev) => ({ ...prev, ...part }));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = onSave(edit);
    setError(problem);
    if (!problem) onClose();
  }

  return (
    <Modal title="Kategorie bearbeiten" maxWidth="md" onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Name">
          <input
            required
            autoFocus
            value={edit.label}
            onChange={(e) => change({ label: e.target.value })}
            className={fieldClass}
          />
        </Field>
        <Field label="Kurzname für die Filter (optional)">
          <input
            value={edit.shortLabel}
            onChange={(e) => change({ shortLabel: e.target.value })}
            className={fieldClass}
          />
        </Field>
        <fieldset className="flex flex-col gap-3 border-t border-line pt-4">
          <legend className="sr-only">Vorgaben für neue Artikel</legend>
          <p className="text-[15px] text-muted">
            Vorgaben für neue Artikel. Vorhandene Artikel behalten ihre Einstellungen.
          </p>
          {!isBeverageCategory(category) && (
            <Field label="Einheit">
              <input
                value={edit.unit}
                onChange={(e) => change({ unit: e.target.value })}
                placeholder="z. B. Stück, Packung, Rolle"
                className={fieldClass}
              />
            </Field>
          )}
          {SWITCHES.map(({ key, label }) => (
            <label key={key} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={edit[key]}
                onChange={(e) => change({ [key]: e.target.checked })}
                className="h-5 w-5 shrink-0 accent-accent-500"
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        {error && <Notice tone="no">{error}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>Abbrechen</Button>
          <Button type="submit" variant="primary">
            Speichern
          </Button>
        </div>
      </form>
    </Modal>
  );
};
