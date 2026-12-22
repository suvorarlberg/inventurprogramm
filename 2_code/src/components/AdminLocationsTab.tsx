import React from 'react';
import { ShelfQrPrintManager } from './ShelfQrPrintManager';
import { printPage } from '../utils/apple';
import type { AdminState } from './AdminView.state';

/** Admin-Bereich „locations“, aus AdminView.tsx herausgelöst. */
export const AdminLocationsTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    items,
    setAdminSelectedSpot,
    setAdminSpotScannerOpen,
    setPrintLabelSize,
    setPrintMode,
    setPrintQrMode,
    setSpotsToPrint,
    settings,
  } = s;

  return (
    <ShelfQrPrintManager
      items={items}
      settings={settings}
      onOpenSpotModal={(spot) => setAdminSelectedSpot(spot)}
      onOpenScannerModal={() => setAdminSpotScannerOpen(true)}
      onPrintLabels={(spots, size, qrMode) => {
        setSpotsToPrint(spots);
        setPrintLabelSize(size);
        setPrintQrMode(qrMode);
        setPrintMode('shelf_labels');
        setTimeout(() => {
          printPage();
        }, 80);
      }}
    />
  );
};
