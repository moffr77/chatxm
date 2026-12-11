package com.chatxm.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.util.Log;
import android.widget.Toast;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends Activity {

    private static final String TAG = "ChatXm";
    private static final int REQ_FILE = 1001;
    private static final int REQ_MIC = 1002;

    private WebView web;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private boolean ttsArOk = false;
    private SpeechRecognizer sr;
    private ValueCallback<Uri[]> filePathCallback;
    private long lastBack = 0L;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 21) {
            w.setStatusBarColor(Color.parseColor("#07060f"));
            w.setNavigationBarColor(Color.parseColor("#07060f"));
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#07060f"));
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#07060f"));
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        try {
            s.setAllowFileAccessFromFileURLs(true);
            s.setAllowUniversalAccessFromFileURLs(true);
        } catch (Throwable t) { Log.w(TAG, "file flags: " + t); }
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        if (Build.VERSION.SDK_INT >= 21) s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); return true; }
                    catch (Throwable t) { return false; }
                }
                return false;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    public void run() { request.grant(request.getResources()); }
                });
            }
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = cb;
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    startActivityForResult(Intent.createChooser(i, "اختار ملف"), REQ_FILE);
                    return true;
                } catch (Throwable t) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        web.addJavascriptInterface(new Bridge(), "ChatXmNative");
        web.loadUrl("file:///android_asset/www/index.html");

        try {
            tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
                public void onInit(int status) {
                    if (status == TextToSpeech.SUCCESS) {
                        ttsReady = true;
                        try {
                            int ok = tts.setLanguage(new Locale("ar", "EG"));
                            ttsArOk = !(ok == TextToSpeech.LANG_MISSING_DATA || ok == TextToSpeech.LANG_NOT_SUPPORTED);
                            if (!ttsArOk) tts.setLanguage(Locale.getDefault());
                            tts.setSpeechRate(1.0f);
                        } catch (Throwable t) { Log.w(TAG, "tts lang " + t); }
                    }
                }
            });
        } catch (Throwable t) { Log.w(TAG, "tts " + t); }
    }

    /* ---------------- speech recognition ---------------- */
    private void startListening() {
        if (Build.VERSION.SDK_INT >= 23 &&
                checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            js("window.__voice&&window.__voice({type:'error',msg:'محتاج إذن المايك'})");
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            js("window.__voice&&window.__voice({type:'error',code:'no_recognizer',msg:'مفيش خدمة تحويل كلام لنص على الجهاز ده'})");
            return;
        }
        runOnUiThread(new Runnable() {
            public void run() {
                try {
                    if (sr != null) { sr.destroy(); sr = null; }
                    sr = SpeechRecognizer.createSpeechRecognizer(MainActivity.this);
                    sr.setRecognitionListener(new RecognitionListener() {
                        public void onReadyForSpeech(Bundle p) { js("window.__voice&&window.__voice({type:'start'})"); }
                        public void onBeginningOfSpeech() {}
                        public void onRmsChanged(float v) {}
                        public void onBufferReceived(byte[] v) {}
                        public void onEndOfSpeech() {}
                        public void onEvent(int t, Bundle p) {}
                        public void onError(int code) {
                            js("window.__voice&&window.__voice({type:'error',msg:'" + errMsg(code) + "'})");
                            js("window.__voice&&window.__voice({type:'end'})");
                        }
                        public void onResults(Bundle res) {
                            ArrayList<String> list = res.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            String text = (list != null && !list.isEmpty()) ? list.get(0) : "";
                            js("window.__voice&&window.__voice({type:'result',text:" + quote(text) + "})");
                            js("window.__voice&&window.__voice({type:'end'})");
                        }
                        public void onPartialResults(Bundle p) {}
                    });
                    Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-EG");
                    i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "ar-EG");
                    i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                    i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
                    sr.startListening(i);
                } catch (Throwable t) {
                    js("window.__voice&&window.__voice({type:'error',msg:'مش قادر أشغل المايك'})");
                }
            }
        });
    }

    private String errMsg(int code) {
        switch (code) {
            case SpeechRecognizer.ERROR_NO_MATCH: return "مش سمعت كلام واضح، جرّب تاني";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: return "مفيش صوت، جرّب تاني";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: return "خدمة الصوت محتاجة إنترنت";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: return "محتاج إذن المايك";
            default: return "حصل خطأ في الصوت، جرّب تاني";
        }
    }

    private static String quote(String s) {
        if (s == null) s = "";
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
                    else sb.append(c);
            }
        }
        return sb.append("\"").toString();
    }

    private void js(final String code) {
        runOnUiThread(new Runnable() {
            public void run() {
                try { web.evaluateJavascript(code, null); } catch (Throwable t) {}
            }
        });
    }

    /* ---------------- JS bridge ---------------- */
    public class Bridge {
        @JavascriptInterface
        public String platform() { return "android"; }

        @JavascriptInterface
        public void speak(String text, String lang) {
            if (tts == null || text == null) return;
            try {
                tts.stop();
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "xm");
            } catch (Throwable t) { Log.w(TAG, "speak " + t); }
        }

        @JavascriptInterface
        public void stopSpeak() {
            try { if (tts != null) tts.stop(); } catch (Throwable t) {}
        }

        @JavascriptInterface
        public void listen() { startListening(); }

        @JavascriptInterface
        public void copy(String text) {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("Chat Xm", text));
            } catch (Throwable t) {}
        }

        @JavascriptInterface
        public void share(final String text) {
            if (text == null || text.length() == 0) return;
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_SEND);
                        i.setType("text/plain");
                        i.putExtra(Intent.EXTRA_TEXT, text);
                        startActivity(Intent.createChooser(i, "مشاركة"));
                    } catch (Throwable t) { Log.w(TAG, "share " + t); }
                }
            });
        }

        @JavascriptInterface
        public String ttsStatus() {
            if (tts == null || !ttsReady) return "none";
            return ttsArOk ? "ar" : "no_ar";
        }

        @JavascriptInterface
        public void openTtsSettings() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        startActivity(new Intent("com.android.settings.TTS_SETTINGS"));
                    } catch (Throwable t) {
                        try { startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS)); } catch (Throwable t2) {}
                    }
                }
            });
        }

        @JavascriptInterface
        public void openVoiceSettings() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        startActivity(new Intent(android.provider.Settings.ACTION_VOICE_INPUT_SETTINGS));
                    } catch (Throwable t) {
                        try { startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS)); } catch (Throwable t2) {}
                    }
                }
            });
        }

        @JavascriptInterface
        public void shareImage(String dataUrl, String name) {
            try {
                if (dataUrl == null) return;
                int comma = dataUrl.indexOf(',');
                String b64 = comma > 0 ? dataUrl.substring(comma + 1) : dataUrl;
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                File dir = new File(getCacheDir(), "share");
                if (!dir.exists()) dir.mkdirs();
                String base = (name == null || name.trim().length() == 0) ? "chatxm-" + System.currentTimeMillis() : name.trim();
                base = base.replaceAll("[^A-Za-z0-9_-]", "");
                if (base.length() == 0) base = "chatxm-" + System.currentTimeMillis();
                final File out = new File(dir, base + ".jpg");
                FileOutputStream fos = new FileOutputStream(out);
                fos.write(bytes);
                fos.flush();
                fos.close();
                runOnUiThread(new Runnable() {
                    public void run() {
                        try {
                            Uri u = Uri.parse("content://" + FileShareProvider.AUTHORITY + "/" + out.getName());
                            Intent i = new Intent(Intent.ACTION_SEND);
                            i.setType("image/jpeg");
                            i.putExtra(Intent.EXTRA_STREAM, u);
                            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(Intent.createChooser(i, "مشاركة الصورة"));
                        } catch (Throwable t) { Log.w(TAG, "shareImage send " + t); }
                    }
                });
            } catch (Throwable t) { Log.w(TAG, "shareImage " + t); }
        }

        @JavascriptInterface
        public void saveImage(String dataUrl, String name) {
            try {
                int comma = dataUrl.indexOf(',');
                String b64 = comma > 0 ? dataUrl.substring(comma + 1) : dataUrl;
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                String fname = name + ".jpg";
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Images.Media.DISPLAY_NAME, fname);
                    cv.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    cv.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/ChatXm");
                    Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                    if (uri != null) {
                        OutputStream os = getContentResolver().openOutputStream(uri);
                        os.write(bytes); os.flush(); os.close();
                    }
                } else {
                    java.io.File dir = new java.io.File(Environment.getExternalStoragePublicDirectory(
                            Environment.DIRECTORY_PICTURES), "ChatXm");
                    if (!dir.exists()) dir.mkdirs();
                    java.io.File f = new java.io.File(dir, fname);
                    java.io.FileOutputStream fo = new java.io.FileOutputStream(f);
                    fo.write(bytes); fo.flush(); fo.close();
                }
                js("window.__saved&&window.__saved({ok:true})");
            } catch (Throwable t) {
                js("window.__saved&&window.__saved({ok:false})");
            }
        }
    }

    /* ---------------- lifecycle ---------------- */
    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_FILE) {
            Uri[] out = null;
            if (res == RESULT_OK && data != null) {
                if (data.getData() != null) out = new Uri[]{data.getData()};
                else if (data.getClipData() != null) {
                    ClipData cd = data.getClipData();
                    out = new Uri[cd.getItemCount()];
                    for (int i = 0; i < cd.getItemCount(); i++) out[i] = cd.getItemAt(i).getUri();
                }
            }
            if (filePathCallback != null) { filePathCallback.onReceiveValue(out); filePathCallback = null; }
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] grant) {
        super.onRequestPermissionsResult(req, perms, grant);
        if (req == REQ_MIC && grant.length > 0 && grant[0] == PackageManager.PERMISSION_GRANTED) {
            startListening();
        }
    }

    @Override
    public boolean onKeyDown(int code, KeyEvent ev) {
        if (code == KeyEvent.KEYCODE_BACK) {
            /* let the page close its own sheet or preview first; only leave the app when it has nothing to close */
            final long now = System.currentTimeMillis();
            final boolean second = (now - lastBack) < 2000;
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        web.evaluateJavascript("(window.__xm && window.__xm.back) ? window.__xm.back() : 'exit'",
                            new android.webkit.ValueCallback<String>() {
                                public void onReceiveValue(String value) {
                                    String v = value == null ? "" : value.replace("\"", "");
                                    if (v.equals("handled")) { lastBack = 0L; return; }
                                    if (second) { finish(); return; }
                                    lastBack = now;
                                    try { Toast.makeText(MainActivity.this, "دوس رجوع تاني عشان تخرج", Toast.LENGTH_SHORT).show(); } catch (Throwable t) {}
                                }
                            });
                    } catch (Throwable t) {
                        if (second) finish(); else lastBack = now;
                    }
                }
            });
            return true;
        }
        return super.onKeyDown(code, ev);
    }

    @Override
    protected void onDestroy() {
        try { if (sr != null) { sr.destroy(); sr = null; } } catch (Throwable t) {}
        try { if (tts != null) { tts.stop(); tts.shutdown(); } } catch (Throwable t) {}
        try { if (web != null) { web.destroy(); } } catch (Throwable t) {}
        super.onDestroy();
    }
}
