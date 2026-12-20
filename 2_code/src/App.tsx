import React, { useEffect, useMemo, useState } from 'react';
import { AppSettings } from './types';
import { resolveMemberPermissions } from './data/defaultData';
import { pushConfigToPocketBase } from './utils/pocketbaseSync';
import {
  loadActiveTab,
  loadSettings,
  readScannedLocationFromUrl,
  saveToStorage,
  STORAGE_KEYS,
} from './state/storage';
import { allowedTabs } from './logic/permissions';
import { isWithdrawalOpen } from './logic/inventory';
import { useInventory } from './hooks/useInventory';
import { useCloudSync } from './hooks/useCloudSync';
import { useSession } from './hooks/useSession';
import { ActiveTab, Header } from './components/Header';
import { OpenBookingView } from './components/OpenBookingView';
import { KellerlisteView } from './components/KellerlisteView';
import { HistoryLogView } from './components/HistoryLogView';
import { ShoppingListView } from './components/ShoppingListView';
import { AdminView } from './components/AdminView';
import { InventoryView } from './components/InventoryView';
import { MemberLoginView } from './components/MemberLoginView';
import { PasswordChangeForm } from './components/PasswordChangeForm';
import { Modal } from './components/ui/Modal';

/**
 * Oberste Ebene: verbindet Anmeldung (useSession), Bestand und Buchungen (useInventory) und den
 * Abgleich mit dem Server (useCloudSync) mit den Bereichen der App.
 */
export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>(loadActiveTab);
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [selectedReturnTxId, setSelectedReturnTxId] = useState<string | null>(null);
  // Muss vor loadSettings gelesen werden, das die Parameter aus der Adresszeile entfernt
  const [scannedLocationCode, setScannedLocationCode] = useState(readScannedLocationFromUrl);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  const session = useSession(settings);
  const loggedInMember = session.account;
  const inventory = useInventory(settings);
  const { items, transactions } = inventory;
  const sync = useCloudSync({
    items,
    transactions,
    settings,
    setItems: inventory.setItems,
    setTransactions: inventory.setTransactions,
    setSettings,
  });
  const { syncWithCloud } = sync;

  useEffect(() => saveToStorage(STORAGE_KEYS.SETTINGS, settings), [settings]);
  useEffect(() => saveToStorage(STORAGE_KEYS.ACTIVE_TAB, activeTab), [activeTab]);

  function handleUpdateSettings(newSettings: AppSettings, deletedCatId?: string) {
    setSettings(newSettings);
    if (newSettings.pocketbaseUrl && navigator.onLine) {
      pushConfigToPocketBase(newSettings, deletedCatId ? [deletedCatId] : [])
        .then(() => syncWithCloud(items, transactions, newSettings))
        .catch(() => {});
    }
  }

  // Kellerlisten dürfen auch Mitglieder ändern. Dabei geht nur dieses Feld an den Server.
  function handleUpdateProjectLists(nextLists: AppSettings['projectLists']) {
    const nextSettings = { ...settings, projectLists: nextLists };
    setSettings(nextSettings);
    if (nextSettings.pocketbaseUrl && navigator.onLine) {
      pushConfigToPocketBase(nextSettings, [], ['projectLists']).catch(() => {});
    }
  }

  function handleBulkImportItems(
    newItems: Parameters<typeof inventory.bulkImportItems>[0],
    newCategories: AppSettings['categories'],
    summaryNote: string,
  ) {
    const nextSettings = { ...settings, categories: newCategories };
    inventory.bulkImportItems(newItems, summaryNote, nextSettings);
    // Die Kategorien gehören zu den gemeinsamen Einstellungen
    handleUpdateSettings(nextSettings);
  }

  const lowStockCount = useMemo(() => items.filter((i) => i.quantity < i.minStock).length, [items]);
  const openLoansCount = useMemo(
    () => transactions.filter((t) => isWithdrawalOpen(t, items)).length,
    [transactions, items],
  );
  const projectListsCount = (settings.projectLists || []).length;

  // Rechte kommen aus der Rolle: Admins dürfen alles, Mitglieder das, was in den Einstellungen steht
  const currentPermissions = useMemo(
    () =>
      resolveMemberPermissions(
        loggedInMember,
        settings.memberPermissions,
        settings.adminCanDownloadApp,
        settings.memberOverrides,
      ),
    [
      loggedInMember,
      settings.memberPermissions,
      settings.adminCanDownloadApp,
      settings.memberOverrides,
    ],
  );
  const isCurrentUserAdmin = loggedInMember?.role === 'admin';
  const handleLogout = session.logout;

  // Ein Bereich, den das Konto nicht sehen darf, wird durch den ersten erlaubten ersetzt
  useEffect(() => {
    if (!loggedInMember) return;
    const tabs = allowedTabs(currentPermissions, isCurrentUserAdmin);
    if (tabs.length > 0 && !tabs.includes(activeTab)) setActiveTab(tabs[0]);
  }, [loggedInMember, currentPermissions, isCurrentUserAdmin, activeTab]);

  // Vor dem Eintritt in das Programm meldet man sich mit seinem Konto aus PocketBase an
  if (!loggedInMember) {
    return (
      <MemberLoginView
        clubName={settings.clubName}
        settings={settings}
        onLoginSuccess={(account) => {
          session.setAccount(account);
          saveToStorage(STORAGE_KEYS.LAST_PERSON_NAME, account.name);
          void syncWithCloud();
        }}
      />
    );
  }

  const currentUserName = loggedInMember.name;

  return (
    <div className="min-h-screen bg-page text-fg flex flex-col">
      <Header
        clubName={settings.clubName}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        lowStockCount={lowStockCount}
        openLoansCount={openLoansCount}
        projectListsCount={projectListsCount}
        isOnline={sync.isOnline}
        hasCloudConfig={sync.hasCloudConfig}
        unsyncedCount={sync.unsyncedCount}
        isSyncing={sync.isSyncing}
        onManualSync={() => syncWithCloud()}
        currentUserName={currentUserName}
        isCurrentUserAdmin={isCurrentUserAdmin}
        userPermissions={currentPermissions}
        onLogout={handleLogout}
        onChangePassword={isCurrentUserAdmin ? undefined : () => setShowPasswordChange(true)}
      />

      <main
        className={`flex-1 w-full mx-auto px-3 sm:px-6 py-5 ${
          activeTab === 'booking' || activeTab === 'inventory' ? 'max-w-7xl' : 'max-w-5xl'
        }`}
      >
        {activeTab === 'booking' && (
          <OpenBookingView
            items={items}
            transactions={transactions}
            settings={settings}
            currentUserName={currentUserName}
            userPermissions={currentPermissions}
            selectedReturnTxId={selectedReturnTxId}
            onClearSelectedReturnTx={() => setSelectedReturnTxId(null)}
            onExecuteBooking={inventory.executeBooking}
            onUpdateItemExpiry={inventory.updateItemExpiry}
            onUpdateItemLocation={inventory.updateItemLocation}
            onBulkUpdateItemLocations={inventory.bulkUpdateItemLocations}
            onSaveItems={
              isCurrentUserAdmin || currentPermissions.canCreateItems
                ? inventory.saveItems
                : undefined
            }
            isAdmin={isCurrentUserAdmin}
            onAssignItemToParent={inventory.assignItemToParent}
            onDeleteItem={isCurrentUserAdmin ? inventory.deleteItem : undefined}
            onUpdateItemSpiceLevel={inventory.updateItemSpiceLevel}
            scannedLocationCode={scannedLocationCode}
            onClearScannedLocationCode={() => setScannedLocationCode(null)}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryView
            items={items}
            categories={settings.categories}
            currentUserName={currentUserName}
            isAdmin={isCurrentUserAdmin}
            canCreateItems={isCurrentUserAdmin || currentPermissions.canCreateItems}
            onSaveCounts={(quantities, personName) =>
              inventory.saveInitialInventory(quantities, undefined, undefined, personName)
            }
            onSaveItems={inventory.saveItems}
          />
        )}

        {activeTab === 'kellerliste' && (
          <KellerlisteView
            items={items}
            settings={settings}
            currentUserName={currentUserName}
            onUpdateProjectLists={handleUpdateProjectLists}
            onExecuteBookingFromList={inventory.executeBooking}
          />
        )}

        {activeTab === 'history' && (
          <HistoryLogView
            transactions={transactions}
            items={items}
            onStartReturnFromTx={(txId) => {
              setSelectedReturnTxId(txId);
              setActiveTab('booking');
            }}
            onUndoTransaction={inventory.undoTransaction}
            isAdmin={isCurrentUserAdmin}
            currentAccountId={loggedInMember.id}
          />
        )}

        {activeTab === 'shopping' && (
          <ShoppingListView
            items={items}
            transactions={transactions}
            onExecuteBooking={inventory.executeBooking}
            canRestock={currentPermissions.canRestock}
          />
        )}

        {activeTab === 'admin' && (
          <AdminView
            items={items}
            transactions={transactions}
            settings={settings}
            currentAccount={loggedInMember}
            isCurrentUserAdmin={isCurrentUserAdmin}
            canDoInitialInventory={currentPermissions.canDoInitialInventory}
            onSaveInitialInventory={inventory.saveInitialInventory}
            onUpsertItem={inventory.upsertItem}
            onSaveItems={inventory.saveItems}
            onBulkUpsertItems={inventory.bulkUpsertItems}
            onUpdateItemLocation={inventory.updateItemLocation}
            onBulkUpdateItemLocations={inventory.bulkUpdateItemLocations}
            onAddSubItems={inventory.addSubItems}
            onAssignItemToParent={inventory.assignItemToParent}
            onBulkAssignItemsToParent={inventory.bulkAssignItemsToParent}
            onDeleteItem={inventory.deleteItem}
            onBulkImportItems={handleBulkImportItems}
            onUpdateSettings={handleUpdateSettings}
            onManualSync={() => syncWithCloud()}
            isSyncing={sync.isSyncing}
            onKeepOnlyTransactions={isCurrentUserAdmin ? inventory.keepOnlyTransactions : undefined}
          />
        )}
      </main>

      {/* Eigenes Passwort ändern. Admin-Passwörter ändert der Superuser im Dashboard (wie in SiP). */}
      {showPasswordChange && (
        <Modal title="Passwort ändern" maxWidth="md" onClose={() => setShowPasswordChange(false)}>
          <PasswordChangeForm
            settings={settings}
            username={loggedInMember.username}
            title="Neues Passwort festlegen"
            description="Danach meldest du dich mit dem neuen Passwort wieder an, auch auf deinen anderen Geräten."
            submitLabel="Passwort ändern"
            onChanged={() => {
              setShowPasswordChange(false);
              handleLogout();
            }}
            onCancel={() => setShowPasswordChange(false)}
          />
        </Modal>
      )}
    </div>
  );
};
