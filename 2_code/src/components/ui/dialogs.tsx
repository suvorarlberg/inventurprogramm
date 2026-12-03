import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';
import { Modal } from './Modal';

/**
 * Meldungen und Rückfragen im Design der App. Ersetzt `alert` und `confirm` des Browsers, die nicht
 * zum Design passen und in manchen Browsern blockiert werden. `DialogHost` muss einmal eingebunden sein.
 */

type Tone = 'info' | 'ok' | 'no';
interface Message {
  id: number;
  text: string;
  tone: Tone;
}
interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger: boolean;
  resolve: (ok: boolean) => void;
}

let nextId = 1;
let messages: Message[] = [];
let confirmQueue: ConfirmRequest[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** Kurze Meldung unten auf dem Bildschirm. Fehler bleiben stehen, bis man sie schließt. */
export function showMessage(text: string, tone: Tone = 'info') {
  const id = nextId++;
  messages = [...messages, { id, text, tone }];
  emit();
  if (tone !== 'no') setTimeout(() => dismissMessage(id), 6000);
}

function dismissMessage(id: number) {
  messages = messages.filter((message) => message.id !== id);
  emit();
}

/** Rückfrage mit zwei Knöpfen. Schließen oder Escape zählt wie „Abbrechen“. */
export function askConfirm(options: {
  message: string;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}): Promise<boolean> {
  return new Promise((resolve) => {
    confirmQueue = [
      ...confirmQueue,
      {
        title: options.title ?? 'Bist du sicher?',
        message: options.message,
        confirmLabel: options.confirmLabel ?? 'OK',
        cancelLabel: options.cancelLabel ?? 'Abbrechen',
        danger: options.danger ?? false,
        resolve,
      },
    ];
    emit();
  });
}

function answer(ok: boolean) {
  const [current, ...rest] = confirmQueue;
  if (!current) return;
  confirmQueue = rest;
  emit();
  current.resolve(ok);
}

const TONE_CLASS: Record<Tone, string> = {
  info: 'border-control text-fg',
  ok: 'border-ok text-ok',
  no: 'border-no text-no',
};

export const DialogHost: React.FC = () => {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  const current = confirmQueue[0];

  return (
    <>
      {messages.length > 0 && (
        <div className="fixed inset-x-4 bottom-4 z-[60] flex flex-col gap-2 sm:left-auto sm:w-96">
          {messages.map((message) => (
            <div
              key={message.id}
              role={message.tone === 'no' ? 'alert' : 'status'}
              className={`flex items-start gap-2 rounded-lg border bg-panel px-3.5 py-3 ${TONE_CLASS[message.tone]}`}
            >
              <p className="min-w-0 flex-1 whitespace-pre-line wrap-anywhere">{message.text}</p>
              <button
                type="button"
                aria-label="Meldung schließen"
                onClick={() => dismissMessage(message.id)}
                className="-m-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:text-fg"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
      {current && (
        <Modal title={current.title} maxWidth="md" onClose={() => answer(false)}>
          <div className="flex flex-col gap-4">
            <p className="whitespace-pre-line">{current.message}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => answer(false)}>{current.cancelLabel}</Button>
              <Button
                variant={current.danger ? 'no' : 'primary'}
                autoFocus
                onClick={() => answer(true)}
              >
                {current.confirmLabel}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
};
