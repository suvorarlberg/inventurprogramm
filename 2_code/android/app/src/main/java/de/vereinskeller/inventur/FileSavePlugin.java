package de.vereinskeller.inventur;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Speichert Textdateien (CSV, JSON, TXT) über den Speichern-Dialog von Android. Die WebView der App
 * verwirft Downloads aus der Webseite ohne Meldung. Mit dem Dialog wählt man den Ordner selbst, die App
 * braucht keine Speicher-Berechtigung und erfährt, ob die Datei wirklich geschrieben wurde.
 */
@CapacitorPlugin(name = "FileSave")
public class FileSavePlugin extends Plugin {

    @PluginMethod
    public void saveText(PluginCall call) {
        String filename = call.getString("filename");
        if (filename == null || call.getString("content") == null) {
            call.reject("Dateiname oder Inhalt fehlt", "FAILED");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mimeType", "text/plain"));
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        try {
            startActivityForResult(call, intent, "onTargetChosen");
        } catch (ActivityNotFoundException e) {
            call.reject("Kein Speichern-Dialog vorhanden", "FAILED", e);
        }
    }

    @ActivityCallback
    private void onTargetChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri target = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            resolve(call, false);
            return;
        }
        // Das Ziel kann auch ein Cloud-Ordner sein, deshalb nicht im Haupt-Thread schreiben
        new Thread(() -> {
            try {
                write(target, call.getString("content", ""));
                resolve(call, true);
            } catch (Exception e) {
                deleteQuietly(target);
                call.reject("Datei nicht gespeichert", "FAILED", e);
            }
        }).start();
    }

    private void write(Uri target, String content) throws IOException {
        // „wt“ leert eine vorhandene Datei, sonst bliebe ihr altes Ende stehen
        try (OutputStream out = getContext().getContentResolver().openOutputStream(target, "wt")) {
            if (out == null) throw new IOException("Ziel nicht beschreibbar");
            out.write(content.getBytes(StandardCharsets.UTF_8));
        }
    }

    /** Eine halb geschriebene Datei soll nicht wie eine Sicherung aussehen */
    private void deleteQuietly(Uri target) {
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), target);
        } catch (Exception ignored) {
            // Nicht jeder Speicherort erlaubt das Löschen
        }
    }

    private static void resolve(PluginCall call, boolean saved) {
        JSObject result = new JSObject();
        result.put("saved", saved);
        call.resolve(result);
    }

    /** Der Dateiinhalt kann für den gesicherten App-Zustand zu groß sein, Android bräche dann ab */
    @Override
    protected Bundle saveInstanceState() {
        return null;
    }
}
