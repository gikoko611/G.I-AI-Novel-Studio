package com.gikoko.ginovelstorygenerator;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.security.KeyStore;

public class MainActivity extends Activity {
    private static final int CREATE_BACKUP = 4101;
    private static final int OPEN_BACKUP = 4102;
    private static final int CREATE_EXPORT = 4103;
    private WebView webView;
    private String pendingBackup = "";
    private byte[] pendingExportBytes = new byte[0];
    private String pendingExportMime = "application/octet-stream";
    private String pendingExportName = "GI-Novel-Export";
    private static final String KEY_ALIAS = "GI_NOVEL_API_KEY_V1";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(android.graphics.Color.rgb(18, 20, 24));
        getWindow().setNavigationBarColor(android.graphics.Color.rgb(18, 20, 24));
        webView = new WebView(this);
        webView.setBackgroundColor(android.graphics.Color.rgb(18, 20, 24));
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        // Keep Android WebView's native long-press selection toolbar (Copy / Select all / Paste).
        webView.setLongClickable(true);
        webView.setHapticFeedbackEnabled(true);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        webView.getSettings().setAllowFileAccess(true);
        webView.getSettings().setAllowContentAccess(true);
        // Packaged trusted app assets need HTTPS API access from the local asset origin.
        webView.getSettings().setAllowUniversalAccessFromFileURLs(true);
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient());
        webView.addJavascriptInterface(new NativeBridge(), "GINative");
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
    }

    private class NativeBridge {
        @JavascriptInterface public void exportBackup(String json) {
            runOnUiThread(() -> {
                pendingBackup = json == null ? "{}" : json;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, "GI-Novel-Backup.json");
                startActivityForResult(intent, CREATE_BACKUP);
            });
        }
        @JavascriptInterface public void importBackup() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                startActivityForResult(intent, OPEN_BACKUP);
            });
        }
        @JavascriptInterface public void saveFile(String name, String mime, String base64) {
            runOnUiThread(() -> {
                try {
                    pendingExportBytes = Base64.decode(base64, Base64.DEFAULT);
                    pendingExportMime = (mime == null || mime.isEmpty()) ? "application/octet-stream" : mime;
                    pendingExportName = (name == null || name.isEmpty()) ? "GI-Novel-Export" : name;
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(pendingExportMime);
                    intent.putExtra(Intent.EXTRA_TITLE, pendingExportName);
                    startActivityForResult(intent, CREATE_EXPORT);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Export error: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }
        @JavascriptInterface public void printCurrentPage() {
            runOnUiThread(() -> {
                try {
                    android.print.PrintManager manager = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
                    android.print.PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter("GI Novel");
                    android.print.PrintAttributes attributes = new android.print.PrintAttributes.Builder()
                            .setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4)
                            .setResolution(new android.print.PrintAttributes.Resolution("gi_novel", "GI Novel", 300, 300))
                            .setMinMargins(android.print.PrintAttributes.Margins.NO_MARGINS).build();
                    manager.print("GI Novel", adapter, attributes);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Print error: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }
        @JavascriptInterface public String encryptSecret(String plain) {
            try {
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, getOrCreateSecretKey());
                byte[] encrypted = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
                byte[] iv = cipher.getIV(), packed = new byte[iv.length + encrypted.length];
                System.arraycopy(iv, 0, packed, 0, iv.length);
                System.arraycopy(encrypted, 0, packed, iv.length, encrypted.length);
                return Base64.encodeToString(packed, Base64.NO_WRAP);
            } catch (Exception e) { return "ENC_ERROR:" + e.getMessage(); }
        }
        @JavascriptInterface public String decryptSecret(String packedText) {
            try {
                byte[] packed = Base64.decode(packedText, Base64.NO_WRAP);
                if (packed.length <= 12) return "";
                byte[] iv = new byte[12], encrypted = new byte[packed.length - 12];
                System.arraycopy(packed, 0, iv, 0, 12);
                System.arraycopy(packed, 12, encrypted, 0, encrypted.length);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, getOrCreateSecretKey(), new GCMParameterSpec(128, iv));
                return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
            } catch (Exception e) { return ""; }
        }
        private SecretKey getOrCreateSecretKey() throws Exception {
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            if (store.containsAlias(KEY_ALIAS)) return (SecretKey) store.getKey(KEY_ALIAS, null);
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setRandomizedEncryptionRequired(true).build());
            return generator.generateKey();
        }
        @JavascriptInterface public String appVersion() { return "2.0.1"; }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try {
            if (requestCode == CREATE_BACKUP) {
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    out.write(pendingBackup.getBytes(StandardCharsets.UTF_8));
                }
                Toast.makeText(this, "Backup saved successfully", Toast.LENGTH_LONG).show();
            } else if (requestCode == CREATE_EXPORT) {
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    out.write(pendingExportBytes);
                }
                Toast.makeText(this, "Export saved successfully", Toast.LENGTH_LONG).show();
            } else if (requestCode == OPEN_BACKUP) {
                String json;
                try (InputStream in = getContentResolver().openInputStream(uri);
                     ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[8192]; int n;
                    while ((n = in.read(buffer)) > 0) out.write(buffer, 0, n);
                    json = out.toString("UTF-8");
                }
                String quoted = org.json.JSONObject.quote(json);
                webView.evaluateJavascript("window.restoreBackup(" + quoted + ")", null);
                Toast.makeText(this, "Backup imported", Toast.LENGTH_LONG).show();
            }
        } catch (Exception e) {
            Toast.makeText(this, "Backup error: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}
