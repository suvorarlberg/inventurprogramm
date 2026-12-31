import { rankItems, scoreItem } from '../logic/search';
import React, { startTransition, useState, useMemo, useEffect, useRef } from 'react';
import { findReservationConflicts } from '../logic/reservations';
import {
  AppSettings,
  BookingMode,
  CartEntry,
  CategoryId,
  InventoryItem,
  InventoryTransaction,
  MemberPermissions,
  ParsedTextItem,
  SpiceFillLevel,
} from '../types';
import { DEFAULT_ALLOWED_MEMBERS } from '../data/defaultData';
import { isWithdrawalOpen, openBorrowedByItem, openQuantityOfLine } from '../logic/inventory';
import { formatEnteredAmount, formatExpiryDate, getExpiryStatus, roundStock } from '../utils/units';
import { parseFreeTextBlock } from '../utils/textParser';
import { parseStorageLocationInput, StorageLocationSpot } from '../utils/storageLocations';

/** So lange wartet die Artikelliste nach dem letzten Buchstaben */
const SEARCH_DELAY_MS = 150;

export interface OpenBookingViewProps {
  items: InventoryItem[];
  transactions: InventoryTransaction[];
  settings: AppSettings;
  currentUserName: string;
  userPermissions?: MemberPermissions;
  selectedReturnTxId: string | null;
  onClearSelectedReturnTx: () => void;
  onExecuteBooking: (params: {
    mode: BookingMode;
    entries: CartEntry[];
    personName?: string;
    eventName?: string;
    note?: string;
    relatedTransactionId?: string;
  }) => void;
  onUpdateItemExpiry?: (itemId: string, expiryDate?: string) => void;
  onUpdateItemLocation?: (itemId: string, location?: string) => void;
  onBulkUpdateItemLocations?: (itemIds: string[], location?: string) => void;
  /** Neue Artikel und Unterartikel speichern (Recht „Neue Artikel anlegen“) */
  onSaveItems?: (upserts: InventoryItem[], deleteIds: string[]) => void;
  /** Admins dürfen Unterartikel bearbeiten */
  isAdmin?: boolean;
  onAssignItemToParent?: (itemId: string, parentItem: InventoryItem | null) => void;
  onDeleteItem?: (itemId: string) => void;
  onUpdateItemSpiceLevel?: (itemId: string, level: SpiceFillLevel) => void;
  scannedLocationCode?: string | null;
  onClearScannedLocationCode?: () => void;
  /** Scanner gleich öffnen („QR scannen“ am Symbol der Apple-App) */
  scannerRequested?: boolean;
  onScannerRequestDone?: () => void;
}

/** Zustand und Aktionen von OpenBookingView. Die Teilansichten bekommen alles über das Ergebnis. */
export function useOpenBookingState(props: OpenBookingViewProps) {
  const {
    items,
    transactions,
    settings,
    currentUserName,
    userPermissions,
    selectedReturnTxId,
    onClearSelectedReturnTx,
    onExecuteBooking,
    onUpdateItemExpiry,
    onUpdateItemLocation,
    onBulkUpdateItemLocations,
    onSaveItems,
    isAdmin = false,
    onAssignItemToParent,
    onDeleteItem,
    onUpdateItemSpiceLevel,
    scannedLocationCode,
    onClearScannedLocationCode,
    scannerRequested,
    onScannerRequestDone,
  } = props;
  const canCreateItems =
    Boolean(onSaveItems) && (isAdmin || Boolean(userPermissions?.canCreateItems));
  // Am Handy: zweiter Schritt (Name und Zweck) offen, Suchfeld hat den Fokus, Fenster „Neuer Artikel“
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [newItemOpen, setNewItemOpen] = useState(false);

  const canBook = !userPermissions || userPermissions.canBook;
  const canRestock = !userPermissions || userPermissions.canRestock;
  const [mode, setMode] = useState<BookingMode>(() =>
    !canBook && canRestock ? 'restock' : 'withdraw',
  );

  useEffect(() => {
    if (!canBook && canRestock && mode !== 'restock') {
      setMode('restock');
    } else if (canBook && !canRestock && mode === 'restock') {
      setMode('withdraw');
    }
  }, [canBook, canRestock, mode]);
  const [inputMethod, setInputMethod] = useState<'list' | 'text'>('list');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [searchQuery, setSearchQueryState] = useState('');
  // Zählt hoch, wenn die App die Suche setzt. Das Suchfeld übernimmt dann den neuen Text.
  const [searchRevision, setSearchRevision] = useState(0);
  const typedSearch = useRef('');
  const searchTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(searchTimer.current), []);

  /** Suche von außen setzen, z. B. nach einem QR-Scan */
  function setSearchQuery(text: string) {
    window.clearTimeout(searchTimer.current);
    typedSearch.current = text;
    setSearchQueryState(text);
    setSearchRevision((n) => n + 1);
  }

  /** Beim Tippen: Die Liste zieht nach einer kurzen Pause nach und hält die Eingabe nicht auf. */
  function typeSearch(text: string) {
    typedSearch.current = text;
    window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(
      () => startTransition(() => setSearchQueryState(text)),
      SEARCH_DELAY_MS,
    );
  }

  /** Fenster „Neuer Artikel“ mit dem getippten Text öffnen, auch wenn die Liste noch nachzieht */
  function openNewItem() {
    window.clearTimeout(searchTimer.current);
    setSearchQueryState(typedSearch.current);
    setNewItemOpen(true);
  }

  const [mhdEditingItem, setMhdEditingItem] = useState<InventoryItem | null>(null);
  const [mhdDateDraft, setMhdDateDraft] = useState<string>('');
  const [locationEditingItem, setLocationEditingItem] = useState<InventoryItem | null>(null);
  const [subItemsManagingParent, setSubItemsManagingParent] = useState<InventoryItem | null>(null);
  const [expandedBoxIds, setExpandedBoxIds] = useState<Record<string, boolean>>({});
  const [globalScannerOpen, setGlobalScannerOpen] = useState(false);
  useEffect(() => {
    if (!scannerRequested) return;
    setGlobalScannerOpen(true);
    onScannerRequestDone?.();
    // Nur auf den Wunsch reagieren, nicht auf eine neue Funktion bei jedem Zeichnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannerRequested]);
  const [activeLocationSpot, setActiveLocationSpot] = useState<StorageLocationSpot | null>(null);

  useEffect(() => {
    if (scannedLocationCode) {
      const parsed = parseStorageLocationInput(scannedLocationCode);
      if (parsed) {
        setActiveLocationSpot(parsed);
        setSearchQuery(parsed.code);
      }
      onClearScannedLocationCode?.();
    }
    // Nur auf einen neuen Scan reagieren
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannedLocationCode]);

  // Warenkorb: itemId -> { itemId, amount, unit }
  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  // Bevorzugte Einheit pro Artikel in der Listenansicht (z. B. "Kiste" vs "Flasche")
  const [unitPreference, setUnitPreference] = useState<Record<string, string>>({});

  // Erlaubte Namensliste aus den Einstellungen. Wer angemeldet ist, darf immer unter eigenem Namen
  // buchen, auch wenn die Liste auf diesem Gerät noch nicht abgeglichen ist.
  const allowedMembers = useMemo(() => {
    const list =
      Array.isArray(settings.allowedMembers) && settings.allowedMembers.length > 0
        ? settings.allowedMembers
        : DEFAULT_ALLOWED_MEMBERS;
    const own = currentUserName?.trim();
    return own && !list.some((m) => m.trim().toLowerCase() === own.toLowerCase())
      ? [own, ...list]
      : list;
  }, [settings.allowedMembers, currentUserName]);

  function findAllowedMember(raw: string): string | null {
    const clean = raw.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!clean) return null;
    const found = allowedMembers.find((m) => m.trim().toLowerCase().replace(/\s+/g, ' ') === clean);
    return found || null;
  }

  // Personen- & Event-Felder (Person wird automatisch aus dem eingeloggten Account übernommen)
  const [personName, setPersonName] = useState<string>(() => currentUserName || '');
  useEffect(() => {
    if (currentUserName) {
      setPersonName(currentUserName);
    }
  }, [currentUserName]);
  const [showMemberDropdown, setShowMemberDropdown] = useState<boolean>(false);
  const [eventName, setEventName] = useState<string>('');
  const [note, setNote] = useState<string>('');

  // Freitext-Parser State
  const [freeText, setFreeText] = useState<string>('');
  const [parsedPreview, setParsedPreview] = useState<ParsedTextItem[]>([]);

  // Event-/Rückgabe-Assistent State
  const [activeReturnTxId, setActiveReturnTxId] = useState<string | null>(null);
  const [returnAmounts, setReturnAmounts] = useState<
    Record<string, { amount: number; unit: string }>
  >({});

  // Erfolgsmeldung & Warnhinweise
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [nameError, setNameError] = useState<boolean>(false);
  const [nameErrorMessage, setNameErrorMessage] = useState<string>('');
  const personInputRef = React.useRef<HTMLInputElement>(null);

  const filteredMemberSuggestions = useMemo(() => {
    const q = personName.trim().toLowerCase();
    if (!q) return allowedMembers;
    const exactMatch = allowedMembers.some((m) => m.toLowerCase() === q);
    if (exactMatch) return allowedMembers;
    return allowedMembers.filter((m) => m.toLowerCase().includes(q));
  }, [personName, allowedMembers]);

  // Aktuell offen ausgeliehene / entnommene Menge pro Artikel (in Haupteinheit)
  const openWithdrawnByItem = useMemo(
    () => openBorrowedByItem(transactions, items),
    [transactions, items],
  );

  function getMaxReturnInUnit(item: InventoryItem, maxPrimary: number, unit: string): number {
    if (
      item.subUnit &&
      item.subUnitsPerUnit &&
      item.subUnitsPerUnit > 1 &&
      unit.trim().toLowerCase() === item.subUnit.trim().toLowerCase()
    ) {
      return roundStock(maxPrimary * item.subUnitsPerUnit);
    }
    return roundStock(maxPrimary);
  }

  function getMaxAllowedForModeInUnit(
    item: InventoryItem,
    targetMode: BookingMode,
    unit: string,
  ): number {
    if (targetMode === 'withdraw') {
      return getMaxReturnInUnit(item, Math.max(0, item.quantity), unit);
    }
    if (targetMode === 'return') {
      const openPrimary = openWithdrawnByItem[item.id] || 0;
      return getMaxReturnInUnit(item, openPrimary, unit);
    }
    return Infinity;
  }

  function showWarningBanner(msg: string) {
    setWarningBanner(msg);
    setTimeout(() => {
      setWarningBanner((prev) => (prev === msg ? null : prev));
    }, 5500);
  }

  // Wenn in den Modus "withdraw" oder "return" gewechselt wird, Warenkorb automatisch auf Lagerbestand bzw. ausgeliehene Menge begrenzen
  useEffect(() => {
    if (mode === 'restock') return;
    setCart((prev) => {
      const next: Record<string, CartEntry> = {};
      for (const [id, entry] of Object.entries(prev)) {
        const item = items.find((i) => i.id === id);
        if (!item) continue;
        const maxInUnit = getMaxAllowedForModeInUnit(item, mode, entry.unit);
        const clamped = roundStock(Math.min(entry.amount, maxInUnit));
        if (clamped > 0) {
          next[id] = { ...entry, amount: clamped };
        }
      }
      return next;
    });
    // Nur wenn sich Modus oder Bestand ändern, nicht bei jeder neuen Hilfsfunktion
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, openWithdrawnByItem, items]);

  // Wenn aus dem Logbuch eine Entnahme zur Rückgabe ausgewählt wurde
  useEffect(() => {
    if (selectedReturnTxId) {
      setMode('return');
      initEventReturn(selectedReturnTxId);
      onClearSelectedReturnTx();
    }
    // Nur auf eine neue Auswahl im Logbuch reagieren
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedReturnTxId]);

  // Offene / frühere Entnahmen für den Event-Rückgabe-Modus finden
  const recentWithdrawals = useMemo(() => {
    return transactions.filter((tx) => isWithdrawalOpen(tx, items)).slice(0, 12);
  }, [transactions, items]);

  const activeReturnTx = useMemo(
    () => transactions.find((t) => t.id === activeReturnTxId) || null,
    [transactions, activeReturnTxId],
  );

  function initEventReturn(txId: string) {
    const tx = transactions.find((t) => t.id === txId);
    if (!tx) return;
    setActiveReturnTxId(txId);
    if (tx.personName) setPersonName(tx.personName);
    if (tx.eventName) setEventName(tx.eventName);

    const initial: Record<string, { amount: number; unit: string }> = {};
    for (const line of tx.items) {
      const catItem = items.find((i) => i.id === line.itemId);
      const remainingPrimary = openQuantityOfLine(tx, line, catItem);

      // Bei Leihgeräten (Werkzeug/Technik) standardmäßig die volle offene Menge vorauswählen,
      // bei Verbrauchsmaterial/Getränken 0 (sodass man nur einträgt, was übrig geblieben ist)
      if (catItem?.isReturnable) {
        initial[line.itemId] = {
          amount: remainingPrimary,
          unit: catItem.unit,
        };
      } else {
        initial[line.itemId] = {
          amount: 0,
          unit: line.enteredUnit || catItem?.unit || 'Stück',
        };
      }
    }
    setReturnAmounts(initial);
  }

  // Lokale Freitext-Erkennung automatisch aktualisieren, sobald Text geändert wird
  useEffect(() => {
    if (!freeText.trim()) {
      setParsedPreview([]);
      return;
    }
    const res = parseFreeTextBlock(freeText, items);
    setParsedPreview(res.items);
    if (res.suggestedEvent && !eventName) {
      setEventName(res.suggestedEvent);
    }
    if (res.suggestedPerson && !personName) {
      setPersonName(res.suggestedPerson);
    }
    // Vorschläge nur beim Ändern des Textes, eigene Eingaben bleiben
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freeText, items]);

  function applyParsedItemsToCart() {
    const nextCart = { ...cart };
    let count = 0;
    let cappedWarning = false;

    for (const p of parsedPreview) {
      if (!p.matchedItem || p.amount <= 0) continue;
      const itemId = p.matchedItem.id;
      const existing = nextCart[itemId];

      let desiredAmount =
        existing && existing.unit === p.unit
          ? roundStock(existing.amount + p.amount)
          : roundStock(p.amount);

      if (mode === 'withdraw' || mode === 'return') {
        const maxInUnit = getMaxAllowedForModeInUnit(p.matchedItem, mode, p.unit);
        if (desiredAmount > maxInUnit) {
          desiredAmount = maxInUnit;
          cappedWarning = true;
        }
      }

      if (desiredAmount > 0) {
        nextCart[itemId] = {
          itemId,
          amount: desiredAmount,
          unit: p.unit,
        };
        setUnitPreference((prev) => ({ ...prev, [itemId]: p.unit }));
        count++;
      }
    }

    setCart(nextCart);
    setFreeText('');
    setParsedPreview([]);
    setInputMethod('list');
    if (cappedWarning) {
      showWarningBanner(
        mode === 'withdraw'
          ? 'Hinweis: Entnahmemengen wurden auf den aktuell verfügbaren Lagerbestand begrenzt.'
          : 'Hinweis: Rückgabemengen wurden auf die maximal ausgeliehene Menge begrenzt. Extra Inventar kann über „Befüllen / Einkauf“ hinzugefügt werden.',
      );
    }
    if (count > 0) {
      showTemporaryBanner(`${count} erkannte Position(en) in deine Auswahl übernommen!`);
    }
  }

  function showTemporaryBanner(msg: string) {
    setSuccessBanner(msg);
    setTimeout(() => {
      setSuccessBanner((prev) => (prev === msg ? null : prev));
    }, 4500);
  }

  function getSelectedUnit(item: InventoryItem): string {
    return unitPreference[item.id] || cart[item.id]?.unit || item.unit;
  }

  function handleUnitSwitch(item: InventoryItem, newUnit: string) {
    setUnitPreference((prev) => ({ ...prev, [item.id]: newUnit }));
    if (cart[item.id]) {
      setCart((prev) => {
        const currentEntry = prev[item.id];
        if (!currentEntry) return prev;
        let nextAmt = currentEntry.amount;
        if (mode === 'withdraw' || mode === 'return') {
          const maxInUnit = getMaxAllowedForModeInUnit(item, mode, newUnit);
          nextAmt = roundStock(Math.min(nextAmt, maxInUnit));
        }
        if (nextAmt <= 0) {
          const copy = { ...prev };
          delete copy[item.id];
          return copy;
        }
        return {
          ...prev,
          [item.id]: {
            ...currentEntry,
            amount: nextAmt,
            unit: newUnit,
          },
        };
      });
    }
  }

  function adjustCartAmount(item: InventoryItem, delta: number) {
    const unit = getSelectedUnit(item);
    const current = cart[item.id]?.amount || 0;
    let nextAmount = roundStock(Math.max(0, current + delta));

    if (delta > 0 && (mode === 'withdraw' || mode === 'return')) {
      const maxInUnit = getMaxAllowedForModeInUnit(item, mode, unit);
      if (maxInUnit <= 0) {
        showWarningBanner(
          mode === 'withdraw'
            ? `Von „${item.name}“ ist aktuell nichts auf Lager (Bestand: 0).`
            : `Von „${item.name}“ ist aktuell nichts ausgeliehen. Extra Inventar kann über das „Befüllen / Einkauf“-Menü hinzugefügt werden.`,
        );
        return;
      }
      if (nextAmount > maxInUnit) {
        nextAmount = maxInUnit;
        showWarningBanner(
          mode === 'withdraw'
            ? `Maximal ${formatEnteredAmount(maxInUnit, unit)} von „${item.name}“ im Lagerbestand verfügbar.`
            : `Maximal ${formatEnteredAmount(maxInUnit, unit)} von „${item.name}“ zurückgebbar (aktuell ausgeliehen). Extra Inventar bitte über „Befüllen / Einkauf“ hinzufügen.`,
        );
      }
    }

    setCart((prev) => {
      const copy = { ...prev };
      if (nextAmount <= 0) {
        delete copy[item.id];
      } else {
        copy[item.id] = {
          itemId: item.id,
          amount: nextAmount,
          unit,
        };
      }
      return copy;
    });
  }

  function setExactCartAmount(item: InventoryItem, rawVal: string) {
    const unit = getSelectedUnit(item);
    const parsed = parseFloat(rawVal.replace(',', '.'));
    if (isNaN(parsed) || parsed <= 0) {
      setCart((prev) => {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      });
      return;
    }

    let finalAmount = roundStock(parsed);
    if (mode === 'withdraw' || mode === 'return') {
      const maxInUnit = getMaxAllowedForModeInUnit(item, mode, unit);
      if (maxInUnit <= 0) {
        showWarningBanner(
          mode === 'withdraw'
            ? `Von „${item.name}“ ist aktuell nichts auf Lager (Bestand: 0).`
            : `Von „${item.name}“ ist aktuell nichts ausgeliehen. Extra Inventar kann über das „Befüllen / Einkauf“-Menü hinzugefügt werden.`,
        );
        setCart((prev) => {
          const copy = { ...prev };
          delete copy[item.id];
          return copy;
        });
        return;
      }
      if (finalAmount > maxInUnit) {
        finalAmount = maxInUnit;
        showWarningBanner(
          mode === 'withdraw'
            ? `Maximal ${formatEnteredAmount(maxInUnit, unit)} von „${item.name}“ im Lagerbestand verfügbar.`
            : `Maximal ${formatEnteredAmount(maxInUnit, unit)} von „${item.name}“ zurückgebbar (aktuell ausgeliehen). Extra Inventar bitte über „Befüllen / Einkauf“ hinzufügen.`,
        );
      }
    }

    setCart((prev) => ({
      ...prev,
      [item.id]: {
        itemId: item.id,
        amount: finalAmount,
        unit,
      },
    }));
  }

  const subItemsByParentId = useMemo(() => {
    const map: Record<string, InventoryItem[]> = {};
    for (const it of items) {
      if (it.parentItemId) {
        if (!map[it.parentItemId]) map[it.parentItemId] = [];
        map[it.parentItemId].push(it);
      }
    }
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    /** MHD-Suche bleibt wie bisher: Datum oder „mhd“ / „abgelaufen“ */
    function matchesExpiry(item: InventoryItem, q: string): boolean {
      if (!item.expiryDate) return false;
      if (q === 'mhd' || q === 'abgelaufen') {
        const status = getExpiryStatus(item.expiryDate);
        return status === 'expired' || status === 'warning';
      }
      return (
        /\d/.test(q) &&
        (item.expiryDate.includes(q) || formatExpiryDate(item.expiryDate).includes(q))
      );
    }

    const q = searchQuery.trim().toLowerCase();

    const visible = items.filter((item) => {
      // Unterartikel standardmäßig in ihrer Kiste gruppieren (sofern die Kiste existiert)
      if (item.parentItemId && items.some((p) => p.id === item.parentItemId)) {
        return false;
      }
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        const subs = subItemsByParentId[item.id] || [];
        if (!subs.some((s) => s.category === selectedCategory)) {
          return false;
        }
      }
      return true;
    });

    if (!q) return visible;

    // Beste Treffer zuerst. Eine Kiste zählt so gut wie ihr bester Unterartikel.
    return rankItems(visible, q, (item) => {
      let best = 0;
      for (const sub of subItemsByParentId[item.id] || []) {
        best = Math.max(best, scoreItem(sub, q));
      }
      if (best === 0) {
        const all = [item, ...(subItemsByParentId[item.id] || [])];
        if (all.some((it) => matchesExpiry(it, q))) best = 10;
      }
      return best;
    });
  }, [items, selectedCategory, searchQuery, subItemsByParentId]);

  const cartEntries = useMemo(() => Object.values(cart).filter((c) => c.amount > 0), [cart]);

  /** Ausgewählte Artikel, die für ein anderes Event als das eingetragene reserviert sind */
  const reservationConflicts = useMemo(
    () =>
      mode === 'withdraw'
        ? findReservationConflicts(cartEntries, eventName, items, settings.projectLists || [])
        : [],
    [mode, cartEntries, eventName, items, settings.projectLists],
  );

  function handleConfirmCartBooking() {
    if (cartEntries.length === 0) return;

    if (reservationConflicts.length > 0) {
      showWarningBanner(
        `Nicht gebucht. Für ein anderes Event reserviert: ${reservationConflicts
          .map((c) => c.item.name)
          .join(', ')}`,
      );
      return;
    }

    const trimmedName = personName.trim();

    // Bei Entnahme aus dem Keller ist der Name zwingend erforderlich
    if (mode === 'withdraw' && !trimmedName) {
      const msg =
        'Bitte gib deinen Namen ein – bei der Entnahme aus dem Keller ist der Name ein Pflichtfeld.';
      setNameError(true);
      setNameErrorMessage(msg);
      personInputRef.current?.focus();
      showWarningBanner(msg);
      return;
    }

    // Sofern ein Name angegeben ist (bei Entnahme immer), muss er in der Liste der erlaubten Namen stehen
    let canonicalName: string | undefined = undefined;
    if (trimmedName) {
      const matched = findAllowedMember(trimmedName);
      if (!matched) {
        const msg = `Der Name „${trimmedName}“ ist nicht freigeschaltet. Bitte wähle deinen vollständigen Namen aus der hinterlegten Namensliste.`;
        setNameError(true);
        setNameErrorMessage(msg);
        setShowMemberDropdown(true);
        personInputRef.current?.focus();
        showWarningBanner(msg);
        return;
      }
      canonicalName = matched;
    }

    setNameError(false);
    setNameErrorMessage('');
    setShowMemberDropdown(false);
    if (canonicalName) {
      setPersonName(canonicalName);
      localStorage.setItem('vk_last_person_name', canonicalName);
    }

    onExecuteBooking({
      mode,
      entries: cartEntries,
      personName: canonicalName,
      eventName: eventName.trim() || undefined,
      note: note.trim() || undefined,
    });

    const actionLabel =
      mode === 'withdraw' ? 'Entnahme' : mode === 'return' ? 'Rückgabe' : 'Befüllung / Einkauf';

    showTemporaryBanner(
      `${actionLabel} mit ${cartEntries.length} Position(en) erfolgreich gebucht!`,
    );
    setCart({});
    setNote('');
  }

  function handleConfirmEventReturn() {
    if (!activeReturnTx) return;

    let canonicalName: string | undefined = activeReturnTx.personName;
    if (personName.trim()) {
      const matched = findAllowedMember(personName.trim());
      if (!matched && personName.trim() !== activeReturnTx.personName) {
        const msg = `Der Name „${personName.trim()}“ steht nicht auf der erlaubten Namensliste.`;
        showWarningBanner(msg);
        return;
      }
      canonicalName = matched || activeReturnTx.personName;
    }

    const entries: CartEntry[] = Object.entries(returnAmounts)
      .filter(([, val]) => val.amount > 0)
      .map(([itemId, val]) => ({
        itemId,
        amount: roundStock(val.amount),
        unit: val.unit,
      }));

    if (entries.length === 0) {
      // Wenn 0 zurückgegeben wird (alles verbraucht), markieren wir das Event trotzdem als abgeschlossen
      onExecuteBooking({
        mode: 'return',
        entries: [],
        personName: canonicalName,
        eventName: eventName.trim() || activeReturnTx.eventName,
        note: 'Alles restlos aufgebraucht (keine Rest-Rückgabe)',
        relatedTransactionId: activeReturnTx.id,
      });
      showTemporaryBanner('Event-Entnahme als vollständig verbraucht / erledigt markiert!');
      setActiveReturnTxId(null);
      return;
    }

    if (canonicalName) {
      localStorage.setItem('vk_last_person_name', canonicalName);
    }

    onExecuteBooking({
      mode: 'return',
      entries,
      personName: canonicalName,
      eventName: eventName.trim() || activeReturnTx.eventName,
      note: note.trim() || `Rückgabe zu ${activeReturnTx.eventName || 'Entnahme'}`,
      relatedTransactionId: activeReturnTx.id,
    });

    showTemporaryBanner(
      `Rückgabe (${entries.length} Positionen) erfolgreich in den Keller gebucht!`,
    );
    setActiveReturnTxId(null);
    setReturnAmounts({});
    setNote('');
  }

  const modeConfig = {
    withdraw: {
      title: 'Entnehmen (Aus dem Keller holen)',
      subtitle: 'Wähle Artikel aus der Liste oder füge einen Textblock ein.',
      badgeClass: 'bg-transparent text-fg border-control',
      buttonClass: 'bg-accent-500 hover:bg-accent-400 text-on-accent',
      actionText: 'Entnahme jetzt buchen',
    },
    return: {
      title: 'Zurückgeben (Reste & Leihgeräte einräumen)',
      subtitle:
        'Gib nicht verbrauchte Reste oder ausgeliehenes Equipment zurück (max. ausgeliehene Menge).',
      badgeClass: 'bg-transparent text-fg border-control',
      buttonClass: 'bg-accent-500 hover:bg-accent-400 text-on-accent',
      actionText: 'Rückgabe jetzt buchen',
    },
    restock: {
      title: 'Befüllen / Einkauf einbuchen',
      subtitle: 'Trage neu gekaufte Getränke, Materialien oder Anschaffungen ein.',
      badgeClass: 'bg-transparent text-fg border-control',
      buttonClass: 'bg-accent-500 hover:bg-accent-400 text-on-accent',
      actionText: 'Einkauf / Befüllung buchen',
    },
  }[mode];

  return {
    items,
    transactions,
    settings,
    currentUserName,
    userPermissions,
    selectedReturnTxId,
    onClearSelectedReturnTx,
    onExecuteBooking,
    onUpdateItemExpiry,
    onUpdateItemLocation,
    onBulkUpdateItemLocations,
    onSaveItems,
    isAdmin,
    canCreateItems,
    reservationConflicts,
    checkoutOpen,
    setCheckoutOpen,
    searchFocused,
    setSearchFocused,
    newItemOpen,
    setNewItemOpen,
    onAssignItemToParent,
    onDeleteItem,
    onUpdateItemSpiceLevel,
    scannedLocationCode,
    onClearScannedLocationCode,
    canBook,
    canRestock,
    mode,
    setMode,
    inputMethod,
    setInputMethod,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    searchRevision,
    setSearchQuery,
    typeSearch,
    openNewItem,
    mhdEditingItem,
    setMhdEditingItem,
    mhdDateDraft,
    setMhdDateDraft,
    locationEditingItem,
    setLocationEditingItem,
    subItemsManagingParent,
    setSubItemsManagingParent,
    expandedBoxIds,
    setExpandedBoxIds,
    globalScannerOpen,
    setGlobalScannerOpen,
    activeLocationSpot,
    setActiveLocationSpot,
    cart,
    setCart,
    unitPreference,
    setUnitPreference,
    allowedMembers,
    findAllowedMember,
    personName,
    setPersonName,
    showMemberDropdown,
    setShowMemberDropdown,
    eventName,
    setEventName,
    note,
    setNote,
    freeText,
    setFreeText,
    parsedPreview,
    setParsedPreview,
    activeReturnTxId,
    setActiveReturnTxId,
    returnAmounts,
    setReturnAmounts,
    successBanner,
    setSuccessBanner,
    warningBanner,
    setWarningBanner,
    nameError,
    setNameError,
    nameErrorMessage,
    setNameErrorMessage,
    personInputRef,
    filteredMemberSuggestions,
    openWithdrawnByItem,
    getMaxReturnInUnit,
    getMaxAllowedForModeInUnit,
    showWarningBanner,
    recentWithdrawals,
    activeReturnTx,
    initEventReturn,
    applyParsedItemsToCart,
    showTemporaryBanner,
    getSelectedUnit,
    handleUnitSwitch,
    adjustCartAmount,
    setExactCartAmount,
    subItemsByParentId,
    filteredItems,
    cartEntries,
    handleConfirmCartBooking,
    handleConfirmEventReturn,
    modeConfig,
  };
}

export type OpenBookingViewState = ReturnType<typeof useOpenBookingState>;
