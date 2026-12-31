import SwiftUI
import XCTest

/// Läuft im Simulator gegen ein Test-PocketBase (.github/workflows/apple.yml), nie gegen den echten
/// Server. Der Ablauf dort: `testAnmeldenUndBuchen`, Server aus, `testOhneServerBuchen`, Server an,
/// `testWiederVerbunden`. Die Daten der App bleiben dazwischen erhalten.
final class KellerUITests: XCTestCase {
    private let app = XCUIApplication()
    private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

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

    func testErinnerungenEinschalten() {
        let settings = app.buttons["Einstellungen der App"].firstMatch
        XCTAssertTrue(settings.waitForExistence(timeout: 60), "Der Knopf für die Einstellungen fehlt")
        settings.tap()
        let box = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'Erinnerungen'"))
            .matching(NSPredicate(format: "elementType IN %@", [
                XCUIElement.ElementType.checkBox.rawValue, XCUIElement.ElementType.switch.rawValue
            ])).firstMatch
        XCTAssertTrue(box.waitForExistence(timeout: 30), "Der Haken fehlt:\n\(app.debugDescription)")
        box.tap()
        let allow = springboard.alerts.buttons.matching(NSPredicate(format: "label IN {'Erlauben', 'Allow'}")).firstMatch
        XCTAssertTrue(allow.waitForExistence(timeout: 30), "iOS fragt nicht nach Mitteilungen")
        allow.tap()
        let isOn = expectation(for: NSPredicate(format: "value == '1' OR value == 1"), evaluatedWith: box)
        wait(for: [isOn], timeout: 30)
        snapshot("8 Einstellungen")
    }

    /// Langer Druck aufs App-Symbol, einmal aus dem beendeten Zustand
    func testScannerVomAppSymbol() {
        XCTAssertTrue(app.staticTexts["Cola"].firstMatch.waitForExistence(timeout: 60))
        let icon = springboard.icons["Inventurprogramm"].firstMatch
        let scan = springboard.buttons.matching(NSPredicate(format: "label BEGINSWITH 'QR scannen'")).firstMatch
        // Der Startbildschirm im Simulator verschluckt langes Drücken oder Tippen manchmal
        var menuOpened = false
        var opened = false
        for _ in 0..<3 where !opened {
            if !scan.exists {
                // Aus langem Drücken kann ein kurzes geworden sein, dann läuft die App schon
                app.terminate()
                XCUIDevice.shared.press(.home)
                // Das Symbol kann auf einer anderen Seite des Startbildschirms liegen
                for _ in 0..<3 where !icon.waitForExistence(timeout: 5) || !icon.isHittable { springboard.swipeLeft() }
                guard icon.isHittable else { continue }
                icon.press(forDuration: 1.5)
            }
            guard scan.waitForExistence(timeout: 20) else { continue }
            if !menuOpened { snapshot("9 App-Symbol") }
            menuOpened = true
            scan.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            opened = app.wait(for: .runningForeground, timeout: 20)
        }
        XCTAssertTrue(menuOpened, "„QR scannen“ fehlt:\n\(springboard.debugDescription)")
        let scanner = app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'keine Kamera'")).firstMatch
        let scannerOpened = opened && scanner.waitForExistence(timeout: 60)
        snapshot("10 Vom App-Symbol geöffnet")
        XCTAssertTrue(opened, "Die App hat sich nicht geöffnet:\n\(springboard.debugDescription)")
        XCTAssertTrue(scannerOpened, "Der Scanner öffnet sich nicht:\n\(app.debugDescription)")
    }

    /// Zeichnet das Widget in seinen echten Größen, damit man es ansehen kann
    @MainActor
    func testWidgetAussehen() throws {
        let sizes: [(KellerWidgetView.Size, CGSize)] = [
            (.small, CGSize(width: 158, height: 158)),
            (.medium, CGSize(width: 338, height: 158)),
            (.large, CGSize(width: 338, height: 354))
        ]
        for (size, points) in sizes {
            let view = KellerWidgetView(overview: .example, size: size)
                .padding(16)
                .frame(width: points.width, height: points.height)
                .background(KellerWidgetView.background)
            let renderer = ImageRenderer(content: view)
            renderer.scale = 3
            let picture = XCTAttachment(image: try XCTUnwrap(renderer.uiImage))
            picture.name = "Widget \(size)"
            picture.lifetime = .keepAlways
            add(picture)
        }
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
