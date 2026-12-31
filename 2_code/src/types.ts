export type CategoryId = string;

export type UnitProfile = 'beverage' | 'piece' | 'spice_bulk' | 'consumable';
export type SpiceFillLevel = 'full' | 'half' | 'low' | 'empty';

export interface CategoryInfo {
  id: CategoryId;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  /** Standard-Einstellung für neue Artikel dieser Kategorie: Leihgerät mit Rückgabepflicht? */
  defaultReturnable?: boolean;
  /** Standard-Einstellung: Sollen Artikel dieser Kategorie ein MHD (Ablaufdatum) haben? */
  requiresExpiryDate?: boolean;
  /** Standard-Einstellung: Sind angebrochene Einheiten (Teilmengen) erlaubt? */
  defaultAllowFractions?: boolean;
  /** Standard-Haupteinheit für neue Artikel dieser Kategorie (z. B. "Kiste", "Stück") */
  defaultUnit?: string;
  /** Standard-Einheitsprofil für Artikel dieser Kategorie */
  defaultUnitProfile?: UnitProfile;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: CategoryId;
  /** Lesbarer Name der Kategorie (für automatischen Cloud-Sync eigener Kategorien) */
  categoryLabel?: string;
  /** Einheitsprofil: Getränk (Gebinde/Flaschen), Stückgut (ganze Zahlen), Gewürze (Füllstands-Ampel) oder Verbrauch */
  unitProfile?: UnitProfile;
  /** Füllstand der angebrochenen Packung bei Gewürzen / Schüttgut ('full' | 'half' | 'low' | 'empty') */
  openPackLevel?: SpiceFillLevel;
  /** Haupteinheit, z. B. "Kiste", "Rolle", "Packung", "Stück", "Garnitur", "Dose" */
  unit: string;
  /** Optionale Untereinheit für Gebinde, z. B. "Flasche" bei 1 Kiste = 20 Flaschen */
  subUnit?: string;
  /** Anzahl der Untereinheiten pro Haupteinheit, z. B. 20 */
  subUnitsPerUnit?: number;
  /** Erlaubt angebrochene Einheiten (z. B. 0,5 Rollen oder 0,25 Packungen) */
  allowFractions: boolean;
  /** Muss nach Nutzung wieder zurückgebracht werden (z. B. Werkzeug, Technik, Garnituren) */
  isReturnable: boolean;
  /** Aktueller Bestand in der Haupteinheit (bei Gewürzen: Anzahl geschlossener Vorratspackungen) */
  quantity: number;
  /** Mindestbestand für Warnung & Einkaufsliste (in Haupteinheit) */
  minStock: number;
  /** Zielbestand / Sollbestand. Vorerst ausgeblendet und ohne Wirkung, bleibt nur gespeichert. */
  targetStock?: number;
  /** Lagerort im Vereinskeller (z. B. "GER-E0-P01 • Getränke- und Essensregal (Ebene 0, Platz 01)") */
  location?: string;
  /** Optionaler Überartikel (z. B. Kiste/Box), in dem dieser Unterartikel auf demselben Stellplatz liegt */
  parentItemId?: string;
  /** Ist eine Kiste / ein Behälter. Nur darin legt man Unterartikel an. */
  isContainer?: boolean;
  /** Getränke: Liter pro Flasche (z. B. 1,5). Die Flasche ist die Haupt- oder Untereinheit. */
  litersPerBottle?: number;
  /** Getränke: Flaschengrößen desselben Getränks teilen sich diese Kennung (z. B. Cola 1,5 L und 2 L) */
  drinkGroupId?: string;
  /** Getränke: Name des Getränks ohne Flaschengröße, z. B. „Cola“ */
  drinkGroupName?: string;
  /** Getränke: Mindestbestand des ganzen Getränks in Litern (steht bei jeder Flaschengröße gleich) */
  drinkGroupMinLiters?: number;
  /** Optionales Ablaufdatum / Mindesthaltbarkeitsdatum (MHD) im Format YYYY-MM-DD */
  expiryDate?: string;
  /** Suchbegriffe / Synonyme für die automatische Textblock-Erkennung */
  aliases: string[];
  updatedAt: string;
}

export type BookingMode = 'withdraw' | 'return' | 'restock';
export type TransactionType = BookingMode | 'initial_inventory';

export interface TransactionLineItem {
  itemId: string;
  itemName: string;
  /** Bestandsänderung in der Haupteinheit (negativ bei Entnahme, positiv bei Rückgabe/Befüllung) */
  quantityChange: number;
  /** Vom Nutzer eingegebene Zahl (z. B. 5 bei "5 Flaschen") */
  enteredAmount: number;
  /** Vom Nutzer gewählte Einheit (z. B. "Flasche" oder "Kiste") */
  enteredUnit: string;
  previousStock: number;
  newStock: number;
  /** Wie viel von dieser entnommenen Position bereits später zurückgegeben wurde (in Haupteinheit) */
  returnedQuantity?: number;
  /**
   * Der Rest dieser Position ist erledigt, obwohl nicht alles zurückkam. Wird bei der Rückgabe zu
   * einem Event für Verbrauchsmaterial gesetzt (der Rest wurde verbraucht). Leihgeräte bleiben offen.
   */
  settled?: boolean;
}

/** Was eine Rückgabe einer Entnahme angerechnet hat, damit sich das beim Stornieren zurückdrehen lässt */
export interface ReturnCredit {
  withdrawalId: string;
  itemId: string;
  /** Angerechnete Menge in der Haupteinheit */
  quantity: number;
  /** Diese Rückgabe hat den Rest der Position als verbraucht markiert */
  settled?: boolean;
}

export interface InventoryTransaction {
  id: string;
  timestamp: string;
  type: TransactionType;
  personName?: string;
  eventName?: string;
  note?: string;
  /** Verknüpfung zur ursprünglichen Entnahme (beim Event-/Rückgabe-Modus) */
  relatedTransactionId?: string;
  /** Status für Ausleihen / Event-Entnahmen */
  status?: 'open_loan' | 'partially_returned' | 'completed';
  /** Konto, das die Buchung angelegt hat. Setzt nur der Server (created_by), wird nie hochgeladen. */
  createdBy?: string;
  /** Nur bei Rückgaben: welchen Entnahmen was angerechnet wurde */
  returnCredits?: ReturnCredit[];
  items: TransactionLineItem[];
  /** Wurde diese Buchung bereits mit der Cloud-Datenbank synchronisiert? */
  synced: boolean;
  /** Warum der Server die Buchung zuletzt abgelehnt hat. Nur auf dem Gerät, wird nie hochgeladen. */
  syncError?: string;
}

export interface CartEntry {
  itemId: string;
  /** Menge in der gewählten Eingabeeinheit (enteredUnit) */
  amount: number;
  /** Gewählte Einheit: Entweder item.unit oder item.subUnit */
  unit: string;
  /** Optionales Ablaufdatum bei Befüllung/Einkauf */
  expiryDate?: string;
}

export interface ParsedTextItem {
  rawSegment: string;
  matchedItem?: InventoryItem;
  amount: number;
  unit: string;
  /** Umgerechnete Menge in der Haupteinheit des Artikels */
  normalizedQuantity: number;
  confidence: 'high' | 'medium' | 'low';
}

export interface MemberPermissions {
  /** Darf den Kellerbestand / die Artikel-Übersicht sehen */
  canViewInventory: boolean;
  /** Darf Kellerlisten / Event-Planungen sehen & bearbeiten */
  canViewKellerlisten: boolean;
  /** Darf das Buchungs-Logbuch / die Historie einsehen */
  canViewHistory: boolean;
  /** Darf die Einkaufsliste einsehen */
  canViewShoppingList: boolean;
  /** Darf Entnahmen und Rückgaben ein- und ausbuchen */
  canBook: boolean;
  /** Darf Nachbestellungen / Einkäufe / Befüllungen einbuchen */
  canRestock: boolean;
  /** Darf eine Erstinventur / Bestandszählung durchführen */
  canDoInitialInventory: boolean;
  /** Darf neue Artikel anlegen (beim Buchen, in der Inventur und in Kisten) */
  canCreateItems: boolean;
  /** Sieht den Knopf zum Herunterladen der Android-App */
  canDownloadApp: boolean;
}

export type AccountRole = 'admin' | 'mitglied';

/** Konto aus der PocketBase-Collection `users`. Passwörter kennt nur der Server. */
export interface MemberAccount {
  /** Datensatz-ID in `users` */
  id: string;
  /** Vor- und Nachname, z. B. "Lena Bäcker" */
  name: string;
  /** E-Mail-Adresse in PocketBase, z. B. "lena.baecker@schuelerunion.at" */
  username: string;
  role: AccountRole;
  /** Gesperrte Konten können sich nicht anmelden */
  isDisabled?: boolean;
  /** Muss bei der nächsten Anmeldung ein eigenes Passwort festlegen */
  mustChangePassword?: boolean;
  /** Hinter der Adresse steckt ein echtes Postfach, ein Admin hat sie bestätigt */
  hasRealEmail?: boolean;
  createdAt?: string;
}

/** Teil einer Reservierung: ab wann welche Menge (in der Haupteinheit) reserviert ist */
export interface ReservationPart {
  at: string;
  quantity: number;
}

export interface KellerlisteItem {
  itemId: string;
  itemName: string;
  amount: number;
  unit: string;
  checked?: boolean;
  /** Seit wann diese Menge reserviert ist. Wer zuerst reserviert, bekommt den Artikel zuerst. */
  reservations?: ReservationPart[];
}

export interface KellerlisteProject {
  id: string;
  name: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  note?: string;
  status: 'planned' | 'booked';
  bookedTransactionId?: string;
  items: KellerlisteItem[];
}

export interface AppSettings {
  clubName: string;
  /** Was die Rolle „Mitglied“ sehen und tun darf. Admins dürfen immer alles. */
  memberPermissions?: MemberPermissions;
  /** Ob Admins den Knopf für die Android-App sehen. Sonst dürfen Admins immer alles. */
  adminCanDownloadApp?: boolean;
  /** Ausnahmen für einzelne Mitglieder, nach Konto-ID. Fehlt ein Recht, gilt die Rolle. */
  memberOverrides?: Record<string, Partial<MemberPermissions>>;
  /** Namen, die beim Buchen vorgeschlagen werden. Werden aus den Konten übernommen. */
  allowedMembers: string[];
  /** Gespeicherte Kellerlisten / Projekte (ohne Bestandsabzug, aber mit Reservierung) */
  projectLists: KellerlisteProject[];
  pocketbaseUrl: string;
  commonEvents: string[];
  categories: CategoryInfo[];
  /** Gelöschte Kategorien, damit ein anderes Gerät sie nicht wieder hochlädt */
  deletedCategoryIds?: string[];
}
