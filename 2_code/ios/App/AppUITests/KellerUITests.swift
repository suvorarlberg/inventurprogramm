import XCTest

/// Läuft im Simulator gegen ein Test-PocketBase (.github/workflows/apple.yml), nie gegen den echten
/// Server. Der Ablauf dort: `testAnmeldenUndBuchen`, Server aus, `testOhneServerBuchen`, Server an,
/// `testWiederVerbunden`. Die Daten der App bleiben dazwischen erhalten.
final class KellerUITests: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() {
        continueAfterFailure = false
        app.launch()
    }

    func testAnmeldenUndBuchen() {
        let name = app.webViews.textFields.firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 60), "Die Anmeldung erscheint nicht")
        snapshot("1 Anmeldung")
        name.tap()
        name.typeText("anna.beispiel@example.test")
        let password = app.webViews.secureTextFields.firstMatch
        password.tap()
        password.typeText("anna-eigenes-pw\n")

        XCTAssertTrue(app.staticTexts["Cola"].firstMatch.waitForExistence(timeout: 30), "Nach der Anmeldung fehlt der Bestand")
        dismissPasswordPrompt()
        expectStatus("synchronisiert")
        snapshot("2 Buchen")
        bookOneCola()
        expectText("19 Stück")
        expectStatus("synchronisiert")
        snapshot("3 Gebucht")
    }

    func testOhneServerBuchen() {
        XCTAssertTrue(app.staticTexts["Cola"].firstMatch.waitForExistence(timeout: 30), "Ohne Server fehlt der Bestand")
        snapshot("4 Ohne Server gestartet")
        bookOneCola()
        expectText("18 Stück")
        snapshot("5 Ohne Server gebucht")
    }

    func testWiederVerbunden() {
        XCTAssertTrue(app.staticTexts["Cola"].firstMatch.waitForExistence(timeout: 30))
        expectText("18 Stück")
        expectStatus("synchronisiert")
        snapshot("6 Wieder verbunden")
    }

    /// Der Simulator hat keine Kamera. Geprüft wird, dass man trotzdem weiterkommt.
    func testScannerOhneKamera() {
        let scan = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'QR'")).firstMatch
        XCTAssertTrue(scan.waitForExistence(timeout: 30), "Der Knopf für den QR-Code fehlt")
        scan.tap()
        XCTAssertTrue(
            app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'keine Kamera'")).firstMatch
                .waitForExistence(timeout: 10))
        snapshot("7 Scanner ohne Kamera")
    }

    private func bookOneCola() {
        let plus = app.buttons.matching(NSPredicate(format: "label CONTAINS '+1' OR title CONTAINS '+1'"))
        let card = app.staticTexts["Cola"].firstMatch
        // Der Knopf in derselben Karte ist der nächste unter dem Namen
        let button = plus.allElementsBoundByIndex
            .filter { $0.frame.midY >= card.frame.minY }
            .min { $0.frame.midY < $1.frame.midY }
        guard let button else { return XCTFail("Der Knopf +1 fehlt:\n\(app.debugDescription)") }
        button.tap()
        // Am iPhone kommt die Auswahl zuerst in eine Leiste, der Name folgt im zweiten Schritt
        let next = app.buttons["Weiter"].firstMatch
        let isPhone = UIDevice.current.userInterfaceIdiom == .phone
        if isPhone {
            XCTAssertTrue(next.waitForExistence(timeout: 30), "Die Leiste „Weiter“ fehlt")
            next.tap()
        }
        let person = app.webViews.textFields.matching(NSPredicate(format: "placeholderValue == 'Dein Name'")).firstMatch
        if person.waitForExistence(timeout: 10), (person.value as? String ?? "").contains("Anna") == false {
            person.tap()
            person.typeText("Anna Beispiel\n")
        }
        let book = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Entnahme jetzt buchen'")).firstMatch
        if !book.waitForExistence(timeout: 30) {
            snapshot("Vor dem Buchen")
            return XCTFail("Der Knopf zum Buchen fehlt:\n\(app.debugDescription)")
        }
        book.tap()
    }

    private func expectText(_ text: String) {
        XCTAssertTrue(
            app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
                .waitForExistence(timeout: 30),
            "„\(text)“ erscheint nicht:\n\(app.debugDescription)")
    }

    private func expectStatus(_ text: String) {
        XCTAssertTrue(
            app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", text)).firstMatch
                .waitForExistence(timeout: 30),
            "Status „\(text)“ erscheint nicht:\n\(app.debugDescription)")
    }

    /// iOS bietet nach der Anmeldung an, das Passwort zu speichern
    private func dismissPasswordPrompt() {
        for label in ["Nicht jetzt", "Jetzt nicht", "Not Now"] where app.buttons[label].waitForExistence(timeout: 2) {
            app.buttons[label].tap()
            return
        }
    }

    private func snapshot(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
}
