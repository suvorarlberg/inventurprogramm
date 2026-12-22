import AVFoundation
import UIKit

/// QR-Scanner mit der Kamera-Technik von Apple. Er erkennt Codes schneller und bei weniger Licht als
/// der Scanner im Browser und kann im dunklen Keller die Taschenlampe einschalten.
final class QrScannerViewController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    private let session = AVCaptureSession()
    private let queue = DispatchQueue(label: "keller.qr-scanner")
    private lazy var preview = AVCaptureVideoPreviewLayer(session: session)
    private let torchButton = UIButton(type: .system)
    private var camera: AVCaptureDevice?
    private var onFinish: ((String?) -> Void)?

    init(onFinish: @escaping (String?) -> Void) {
        self.onFinish = onFinish
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Wird nur im Code erstellt") }

    /// Fragt nach der Kamera. Der Rückruf kommt immer auf dem Haupt-Thread, ohne Fehler ist alles bereit.
    static func requestCamera(completion: @escaping (AppleProblem?) -> Void) {
        guard findCamera() != nil else {
            DispatchQueue.main.async {
                completion(AppleProblem(code: "NO_CAMERA", message: "Dieses Gerät hat keine Kamera."))
            }
            return
        }
        AVCaptureDevice.requestAccess(for: .video) { granted in
            DispatchQueue.main.async {
                completion(granted ? nil : AppleProblem(code: "DENIED", message: "Der Zugriff auf die Kamera ist nicht erlaubt."))
            }
        }
    }

    /// Bevorzugt die Kamera auf der Rückseite, am Mac die eingebaute
    private static func findCamera() -> AVCaptureDevice? {
        AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
            ?? AVCaptureDevice.default(for: .video)
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        preview.videoGravity = .resizeAspectFill
        view.layer.addSublayer(preview)
        setUpControls()
        setUpCamera()
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        queue.async { [session] in session.startRunning() }
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        queue.async { [session] in session.stopRunning() }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        preview.frame = view.bounds
        guard let connection = preview.connection, connection.isVideoOrientationSupported else { return }
        switch view.window?.windowScene?.interfaceOrientation {
        case .landscapeLeft: connection.videoOrientation = .landscapeLeft
        case .landscapeRight: connection.videoOrientation = .landscapeRight
        case .portraitUpsideDown: connection.videoOrientation = .portraitUpsideDown
        default: connection.videoOrientation = .portrait
        }
    }

    func metadataOutput(
        _ output: AVCaptureMetadataOutput,
        didOutput metadataObjects: [AVMetadataObject],
        from connection: AVCaptureConnection
    ) {
        let codes = metadataObjects.compactMap { ($0 as? AVMetadataMachineReadableCodeObject)?.stringValue }
        guard let code = codes.first, onFinish != nil else { return }
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        finish(with: code)
    }

    private func finish(with code: String?) {
        guard let onFinish else { return }
        self.onFinish = nil
        dismiss(animated: true) { onFinish(code) }
    }

    private func setUpCamera() {
        guard let camera = Self.findCamera(), let input = try? AVCaptureDeviceInput(device: camera) else { return }
        self.camera = camera
        torchButton.isHidden = !camera.hasTorch
        let output = AVCaptureMetadataOutput()
        guard session.canAddInput(input), session.canAddOutput(output) else { return }
        session.addInput(input)
        session.addOutput(output)
        output.setMetadataObjectsDelegate(self, queue: .main)
        if output.availableMetadataObjectTypes.contains(.qr) { output.metadataObjectTypes = [.qr] }

        // Die kleinen Etiketten am Regal scannt man aus der Nähe
        if (try? camera.lockForConfiguration()) != nil {
            if camera.isAutoFocusRangeRestrictionSupported { camera.autoFocusRangeRestriction = .near }
            camera.unlockForConfiguration()
        }
    }

    private func toggleTorch() {
        guard let camera, camera.hasTorch, (try? camera.lockForConfiguration()) != nil else { return }
        camera.torchMode = camera.torchMode == .on ? .off : .on
        torchButton.configuration?.image = UIImage(
            systemName: camera.torchMode == .on ? "flashlight.on.fill" : "flashlight.off.fill")
        camera.unlockForConfiguration()
    }

    private func setUpControls() {
        let frame = UIView()
        frame.layer.borderColor = UIColor.white.cgColor
        frame.layer.borderWidth = 3
        frame.layer.cornerRadius = 20
        frame.isUserInteractionEnabled = false

        let hint = UILabel()
        hint.text = "QR-Code am Regal in den Rahmen halten"
        hint.textColor = .white
        hint.font = .preferredFont(forTextStyle: .headline)
        hint.adjustsFontForContentSizeCategory = true
        hint.textAlignment = .center
        hint.numberOfLines = 0

        var closeStyle = UIButton.Configuration.gray()
        closeStyle.title = "Abbrechen"
        closeStyle.buttonSize = .large
        closeStyle.baseForegroundColor = .white
        let close = UIButton(configuration: closeStyle, primaryAction: UIAction { [weak self] _ in self?.finish(with: nil) })

        var torchStyle = UIButton.Configuration.gray()
        torchStyle.image = UIImage(systemName: "flashlight.off.fill")
        torchStyle.buttonSize = .large
        torchStyle.baseForegroundColor = .white
        torchButton.configuration = torchStyle
        torchButton.accessibilityLabel = "Taschenlampe"
        torchButton.isHidden = true
        torchButton.addAction(UIAction { [weak self] _ in self?.toggleTorch() }, for: .touchUpInside)

        let buttons = UIStackView(arrangedSubviews: [close, torchButton])
        buttons.spacing = 12

        for item in [frame, hint, buttons] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            frame.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            frame.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            frame.widthAnchor.constraint(equalToConstant: 220),
            frame.heightAnchor.constraint(equalTo: frame.widthAnchor),
            hint.bottomAnchor.constraint(equalTo: frame.topAnchor, constant: -16),
            hint.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 20),
            hint.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -20),
            buttons.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            buttons.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -20)
        ])
    }
}
