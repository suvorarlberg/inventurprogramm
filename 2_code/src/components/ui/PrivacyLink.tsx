import React, { useState } from 'react';
import { Modal } from './Modal';

/**
 * Öffnet die Datenschutzerklärung in einem Fenster, damit angefangene Eingaben erhalten bleiben. Der
 * Text steht nur in public/datenschutz.html. Diese Seite ist auch ohne Anmeldung erreichbar.
 */
export const PrivacyLink: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex min-h-11 items-center rounded-lg px-2 underline underline-offset-3 hover:text-fg cursor-pointer"
      >
        Datenschutz
      </button>
      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Datenschutzerklärung"
        maxWidth="2xl"
      >
        <iframe
          src="./datenschutz.html"
          title="Datenschutzerklärung"
          className="block h-[70dvh] w-full"
        />
      </Modal>
    </>
  );
};
