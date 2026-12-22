package de.vereinskeller.inventur;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashSet;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Lädt die neue APK von der eigenen Webseite und öffnet die Installation von Android. Ob es eine neue
 * Version gibt, entscheidet die Web-App (src/utils/appUpdate.ts). Die Daten der App bleiben erhalten,
 * weil Android die neue Version über die alte installiert.
 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {

    private static final String APK_NAME = "Inventurprogramm.apk";
    private static final int TIMEOUT_MS = 20000;

    private final AtomicBoolean running = new AtomicBoolean(false);

    @PluginMethod
    public void getInfo(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("versionName", installedPackage(0).versionName);
            call.resolve(result);
        } catch (PackageManager.NameNotFoundException e) {
            call.reject("Installierte Version nicht lesbar", "FAILED", e);
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        if (!running.compareAndSet(false, true)) {
            call.reject("Download läuft schon", "BUSY");
            return;
        }
        new Thread(() -> {
            try {
                File apk = download();
                String problem = checkApk(apk);
                if (problem != null) {
                    call.reject("APK passt nicht zur installierten App", problem);
                    return;
                }
                openInstaller(apk);
                call.resolve();
            } catch (IOException e) {
                call.reject("Download fehlgeschlagen", "DOWNLOAD", e);
            } catch (Exception e) {
                call.reject("Installation nicht möglich", "FAILED", e);
            } finally {
                running.set(false);
            }
        }).start();
    }

    /** Die Adresse steht fest in der App (capacitor.config.json) und kommt nie aus der Webseite */
    private File download() throws IOException {
        URL url = new URL(new URL(getBridge().getServerUrl()), APK_NAME);
        File dir = new File(getContext().getCacheDir(), "update");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Ordner fehlt");
        File apk = new File(dir, APK_NAME);

        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(TIMEOUT_MS);
        connection.setReadTimeout(TIMEOUT_MS);
        connection.setUseCaches(false);
        try {
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) {
                throw new IOException("HTTP " + connection.getResponseCode());
            }
            long total = connection.getContentLengthLong();
            long done = 0;
            int lastPercent = -1;
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(apk)) {
                byte[] buffer = new byte[64 * 1024];
                int count;
                while ((count = in.read(buffer)) != -1) {
                    out.write(buffer, 0, count);
                    done += count;
                    int percent = total > 0 ? (int) ((done * 100) / total) : 0;
                    if (percent != lastPercent) {
                        lastPercent = percent;
                        JSObject progress = new JSObject();
                        progress.put("percent", percent);
                        notifyListeners("downloadProgress", progress);
                    }
                }
            }
            if (total > 0 && done != total) throw new IOException("Download unvollständig");
            return apk;
        } finally {
            connection.disconnect();
        }
    }

    /**
     * Prüft vor der Installation, ob Android die Datei über die App installieren kann. Mit anderem
     * Schlüssel ginge das nur nach dem Deinstallieren, und dabei wären offene Buchungen weg.
     */
    @SuppressWarnings("deprecation")
    private String checkApk(File apk) throws PackageManager.NameNotFoundException {
        PackageInfo next = getContext().getPackageManager().getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNATURES);
        PackageInfo current = installedPackage(PackageManager.GET_SIGNATURES);
        if (next == null || !current.packageName.equals(next.packageName)) return "INVALID";
        if (PackageInfoCompat.getLongVersionCode(next) <= PackageInfoCompat.getLongVersionCode(current)) return "NOT_NEWER";
        if (next.signatures != null && current.signatures != null && !sameSignatures(next.signatures, current.signatures)) {
            return "SIGNATURE";
        }
        return null;
    }

    private static boolean sameSignatures(Signature[] a, Signature[] b) {
        return new HashSet<>(Arrays.asList(a)).equals(new HashSet<>(Arrays.asList(b)));
    }

    private PackageInfo installedPackage(int flags) throws PackageManager.NameNotFoundException {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), flags);
    }

    /** Fehlt die Erlaubnis „Unbekannte Apps installieren“, fragt Android hier selbst danach */
    private void openInstaller(File apk) {
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }
}
