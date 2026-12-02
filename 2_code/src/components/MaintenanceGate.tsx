import React, { useState } from 'react';
import { MaintenanceView } from './MaintenanceView';
import { hasMaintenanceBypass, setMaintenanceBypass, useMaintenance } from '../utils/maintenance';

/** Zeigt während der Wartung die Wartungsseite statt der App. Admins können sie umgehen. */
export const MaintenanceGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const maintenance = useMaintenance();
  const [bypassed, setBypassed] = useState(hasMaintenanceBypass);

  if (maintenance.active && !bypassed) {
    return (
      <MaintenanceView
        estimatedTime={maintenance.message}
        onBypass={() => {
          setMaintenanceBypass();
          setBypassed(true);
        }}
      />
    );
  }
  return <>{children}</>;
};
