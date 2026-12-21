package com.chatxm.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.speech.RecognitionListener;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;
import android.util.Base64;
import android.util.Log;
import android.view.KeyEvent;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Locale;

/* loaded from: /tmp/apk/classes.dex */
public class MainActivity extends Activity {
    private static final int REQ_FILE = 1001;
    private static final int REQ_MIC = 1002;
    private static final String TAG = "ChatXm";
    private ValueCallback<Uri[]> filePathCallback;
    private LocalModel lm;
    private SpeechRecognizer sr;
    private TextToSpeech tts;
    private WebView web;
    private boolean ttsReady = false;
    private boolean ttsArOk = false;
    private long lastBack = 0;

    /* JADX INFO: Access modifiers changed from: private */
    public String errMsg(int i) {
        return (i == 1 || i == 2) ? "خدمة الصوت محتاجة إنترنت" : i != 6 ? i != 7 ? i != 9 ? "حصل خطأ في الصوت، جرّب تاني" : "محتاج إذن المايك" : "مش سمعت كلام واضح، جرّب تاني" : "مفيش صوت، جرّب تاني";
    }

    @Override // android.app.Activity
    protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        Window window = getWindow();
        window.addFlags(128);
        window.setStatusBarColor(Color.parseColor("#07060f"));
        window.setNavigationBarColor(Color.parseColor("#07060f"));
        FrameLayout frameLayout = new FrameLayout(this);
        frameLayout.setBackgroundColor(Color.parseColor("#07060f"));
        WebView webView = new WebView(this);
        this.web = webView;
        webView.setBackgroundColor(Color.parseColor("#07060f"));
        frameLayout.addView(this.web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(frameLayout);
        WebSettings settings = this.web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        try {
            settings.setAllowFileAccessFromFileURLs(true);
            settings.setAllowUniversalAccessFromFileURLs(true);
        } catch (Throwable th) {
            Log.w(TAG, "file flags: " + th);
        }
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(-1);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setMixedContentMode(2);
        settings.setTextZoom(100);
        this.web.setWebViewClient(new WebViewClient() { // from class: com.chatxm.app.MainActivity.1
            @Override // android.webkit.WebViewClient
            public boolean shouldOverrideUrlLoading(WebView webView2, String str) {
                if (str == null) {
                    return false;
                }
                if (!str.startsWith("http://") && !str.startsWith("https://")) {
                    return false;
                }
                try {
                    MainActivity.this.startActivity(new Intent("android.intent.action.VIEW", Uri.parse(str)));
                    return true;
                } catch (Throwable unused) {
                    return false;
                }
            }
        });
        this.web.setWebChromeClient(new WebChromeClient() { // from class: com.chatxm.app.MainActivity.2
            @Override // android.webkit.WebChromeClient
            public void onPermissionRequest(final PermissionRequest permissionRequest) {
                MainActivity.this.runOnUiThread(new Runnable() { // from class: com.chatxm.app.MainActivity.2.1
                    @Override // java.lang.Runnable
                    public void run() {
                        PermissionRequest permissionRequest2 = permissionRequest;
                        permissionRequest2.grant(permissionRequest2.getResources());
                    }
                });
            }

            @Override // android.webkit.WebChromeClient
            public boolean onShowFileChooser(WebView webView2, ValueCallback<Uri[]> valueCallback, WebChromeClient.FileChooserParams fileChooserParams) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = valueCallback;
                try {
                    Intent intent = new Intent("android.intent.action.GET_CONTENT");
                    intent.addCategory("android.intent.category.OPENABLE");
                    intent.setType("*/*");
                    MainActivity.this.startActivityForResult(Intent.createChooser(intent, "اختار ملف"), MainActivity.REQ_FILE);
                    return true;
                } catch (Throwable unused) {
                    MainActivity.this.filePathCallback = null;
                    return false;
                }
            }
        });
        this.web.addJavascriptInterface(new Bridge(), "ChatXmNative");
        this.lm = new LocalModel(this, this.web);
        this.web.loadUrl("file:///android_asset/www/index.html");
        try {
            this.tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() { // from class: com.chatxm.app.MainActivity.3
                @Override // android.speech.tts.TextToSpeech.OnInitListener
                public void onInit(int i) {
                    if (i == 0) {
                        MainActivity.this.ttsReady = true;
                        try {
                            int language = MainActivity.this.tts.setLanguage(new Locale("ar", "EG"));
                            MainActivity.this.ttsArOk = (language == -1 || language == -2) ? false : true;
                            if (!MainActivity.this.ttsArOk) {
                                MainActivity.this.tts.setLanguage(Locale.getDefault());
                            }
                            MainActivity.this.tts.setSpeechRate(1.0f);
                        } catch (Throwable th2) {
                            Log.w(MainActivity.TAG, "tts lang " + th2);
                        }
                    }
                }
            });
        } catch (Throwable th2) {
            Log.w(TAG, "tts " + th2);
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void startListening() {
        if (checkSelfPermission("android.permission.RECORD_AUDIO") != 0) {
            requestPermissions(new String[]{"android.permission.RECORD_AUDIO"}, REQ_MIC);
            js("window.__voice&&window.__voice({type:'error',msg:'محتاج إذن المايك'})");
        } else if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            js("window.__voice&&window.__voice({type:'error',code:'no_recognizer',msg:'مفيش خدمة تحويل كلام لنص على الجهاز ده'})");
        } else {
            runOnUiThread(new Runnable() { // from class: com.chatxm.app.MainActivity.4
                @Override // java.lang.Runnable
                public void run() {
                    try {
                        if (MainActivity.this.sr != null) {
                            MainActivity.this.sr.destroy();
                            MainActivity.this.sr = null;
                        }
                        MainActivity mainActivity = MainActivity.this;
                        mainActivity.sr = SpeechRecognizer.createSpeechRecognizer(mainActivity);
                        MainActivity.this.sr.setRecognitionListener(new RecognitionListener() { // from class: com.chatxm.app.MainActivity.4.1
                            @Override // android.speech.RecognitionListener
                            public void onBeginningOfSpeech() {
                            }

                            @Override // android.speech.RecognitionListener
                            public void onBufferReceived(byte[] bArr) {
                            }

                            @Override // android.speech.RecognitionListener
                            public void onEndOfSpeech() {
                            }

                            @Override // android.speech.RecognitionListener
                            public void onEvent(int i, Bundle bundle) {
                            }

                            @Override // android.speech.RecognitionListener
                            public void onPartialResults(Bundle bundle) {
                                try {
                                    ArrayList<String> partial = bundle == null ? null : bundle.getStringArrayList("results_recognition");
                                    if (partial != null && !partial.isEmpty() && partial.get(0) != null) {
                                        MainActivity.this.js("window.__voice&&window.__voice({type:'partial',text:" + MainActivity.quote(partial.get(0)) + "})");
                                    }
                                } catch (Throwable unused) {
                                }
                            }

                            @Override // android.speech.RecognitionListener
                            public void onRmsChanged(float f) {
                            }

                            @Override // android.speech.RecognitionListener
                            public void onReadyForSpeech(Bundle bundle) {
                                MainActivity.this.js("window.__voice&&window.__voice({type:'start'})");
                            }

                            @Override // android.speech.RecognitionListener
                            public void onError(int i) {
                                MainActivity.this.js("window.__voice&&window.__voice({type:'error',msg:'" + MainActivity.this.errMsg(i) + "'})");
                                MainActivity.this.js("window.__voice&&window.__voice({type:'end'})");
                            }

                            @Override // android.speech.RecognitionListener
                            public void onResults(Bundle bundle) {
                                ArrayList<String> stringArrayList = bundle.getStringArrayList("results_recognition");
                                String str = (stringArrayList == null || stringArrayList.isEmpty()) ? "" : stringArrayList.get(0);
                                MainActivity.this.js("window.__voice&&window.__voice({type:'result',text:" + MainActivity.quote(str) + "})");
                                MainActivity.this.js("window.__voice&&window.__voice({type:'end'})");
                            }
                        });
                        Intent intent = new Intent("android.speech.action.RECOGNIZE_SPEECH");
                        intent.putExtra("android.speech.extra.LANGUAGE_MODEL", "free_form");
                        intent.putExtra("android.speech.extra.LANGUAGE", "ar-EG");
                        intent.putExtra("android.speech.extra.LANGUAGE_PREFERENCE", "ar-EG");
                        intent.putExtra("android.speech.extra.MAX_RESULTS", 1);
                        intent.putExtra("android.speech.extra.PARTIAL_RESULTS", false);
                        MainActivity.this.sr.startListening(intent);
                    } catch (Throwable unused) {
                        MainActivity.this.js("window.__voice&&window.__voice({type:'error',msg:'مش قادر أشغل المايك'})");
                    }
                }
            });
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String quote(String str) {
        if (str == null) {
            str = "";
        }
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < str.length(); i++) {
            char charAt = str.charAt(i);
            if (charAt == '\t') {
                sb.append("\\t");
            } else if (charAt == '\n') {
                sb.append("\\n");
            } else if (charAt == '\r') {
                sb.append("\\r");
            } else if (charAt == '\"') {
                sb.append("\\\"");
            } else if (charAt == '\\') {
                sb.append("\\\\");
            } else if (charAt < ' ') {
                sb.append(String.format("\\u%04x", Integer.valueOf(charAt)));
            } else {
                sb.append(charAt);
            }
        }
        sb.append("\"");
        return sb.toString();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void js(final String str) {
        runOnUiThread(new Runnable() { // from class: com.chatxm.app.MainActivity.5
            @Override // java.lang.Runnable
            public void run() {
                try {
                    MainActivity.this.web.evaluateJavascript(str, null);
                } catch (Throwable unused) {
                }
            }
        });
    }

    /* loaded from: /tmp/apk/classes.dex */
    public class Bridge {
        @JavascriptInterface
        public String platform() {
            return "android";
        }

        public Bridge() {
        }

        @JavascriptInterface
        public void speak(String str, String str2) {
            if (MainActivity.this.tts == null || str == null) {
                return;
            }
            try {
                MainActivity.this.tts.stop();
                MainActivity.this.tts.speak(str, 0, null, "xm");
            } catch (Throwable th) {
                Log.w(MainActivity.TAG, "speak " + th);
            }
        }

        @JavascriptInterface
        public void setRate(String rate) {
            if (MainActivity.this.tts == null) {
                return;
            }
            try {
                float f = Float.parseFloat(rate);
                if (f < 0.5f) {
                    f = 0.5f;
                }
                if (f > 1.8f) {
                    f = 1.8f;
                }
                MainActivity.this.tts.setSpeechRate(f);
            } catch (Throwable th) {
                Log.w(MainActivity.TAG, "setRate " + th);
            }
        }

        @JavascriptInterface
        public void speakQueued(String str) {
            if (MainActivity.this.tts == null || str == null) {
                return;
            }
            try {
                MainActivity.this.tts.speak(str, 1, null, "xm" + System.currentTimeMillis());
            } catch (Throwable th) {
                Log.w(MainActivity.TAG, "speakQueued " + th);
            }
        }

        @JavascriptInterface
        public void stopSpeak() {
            try {
                if (MainActivity.this.tts != null) {
                    MainActivity.this.tts.stop();
                }
            } catch (Throwable unused) {
            }
        }

        @JavascriptInterface
        public void listen() {
            MainActivity.this.startListening();
        }

        @JavascriptInterface
        public void copy(String str) {
            try {
                ((ClipboardManager) MainActivity.this.getSystemService("clipboard")).setPrimaryClip(ClipData.newPlainText("Chat Xm", str));
            } catch (Throwable unused) {
            }
        }

        @JavascriptInterface
        public void share(final String str) {
            if (str == null || str.length() == 0) {
                return;
            }
            MainActivity.this.runOnUiThread(new Runnable() { // from class: com.chatxm.app.MainActivity.Bridge.1
                @Override // java.lang.Runnable
                public void run() {
                    try {
                        Intent intent = new Intent("android.intent.action.SEND");
                        intent.setType("text/plain");
                        intent.putExtra("android.intent.extra.TEXT", str);
                        MainActivity.this.startActivity(Intent.createChooser(intent, "مشاركة"));
                    } catch (Throwable th) {
                        Log.w(MainActivity.TAG, "share " + th);
                    }
                }
            });
        }

        @JavascriptInterface
        public String ttsStatus() {
            return (MainActivity.this.tts == null || !MainActivity.this.ttsReady) ? "none" : MainActivity.this.ttsArOk ? "ar" : "no_ar";
        }

        @JavascriptInterface
        public void openTtsSettings() {
            MainActivity.this.runOnUiThread(new Runnable() { // from class: com.chatxm.app.MainActivity.Bridge.2
                @Override // java.lang.Runnable
                public void run() {
                    try {
                        try {
                            MainActivity.this.startActivity(new Intent("com.android.settings.TTS_SETTINGS"));
                        } catch (Throwable unused) {
                        }
                    } catch (Throwable unused2) {
                        MainActivity.this.startActivity(new Intent("android.settings.SETTINGS"));
                    }
                }
            });
        }

        @JavascriptInterface
        public void openVoiceSettings() {
            MainActivity.this.runOnUiThread(new Runnable() { // from class: com.chatxm.app.MainActivity.Bridge.3
                @Override // java.lang.Runnable
                public void run() {
                    try {
                        try {
                            MainActivity.this.startActivity(new Intent("android.settings.VOICE_INPUT_SETTINGS"));
                        } catch (Throwable unused) {
                        }
                    } catch (Throwable unused2) {
                        MainActivity.this.startActivity(new Intent("android.settings.SETTINGS"));
                    }
                }
            });
        }

        @JavascriptInterface
        public void shareImage(final String str, String str2) {
            if (str == null) {
                return;
            }
            try {
                String str3 = str;
                int indexOf = str3.indexOf(44);
                if (indexOf > 0) {
                    str3 = str3.substring(indexOf + 1);
                }
                byte[] decode = Base64.decode(str3, 0);
                File dir = new File(MainActivity.this.getCacheDir(), "share");
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                String name = (str2 == null || str2.trim().length() == 0)
                        ? "chatxm-" + System.currentTimeMillis()
                        : str2.trim();
                name = name.replaceAll("[^A-Za-z0-9_-]", "");
                if (name.length() == 0) {
                    name = "chatxm-" + System.currentTimeMillis();
                }
                if (!name.endsWith(".png") && !name.endsWith(".jpg")) {
                    name = name + ".jpg";
                }
                final File file = new File(dir, name);
                FileOutputStream fos = new FileOutputStream(file);
                fos.write(decode);
                fos.flush();
                fos.close();
                final String mime = name.endsWith(".png") ? "image/png" : "image/jpeg";
                MainActivity.this.runOnUiThread(new Runnable() {
                    @Override // java.lang.Runnable
                    public void run() {
                        try {
                            Uri uri = Uri.parse("content://" + FileShareProvider.AUTHORITY + "/share/" + file.getName());
                            Intent intent = new Intent("android.intent.action.SEND");
                            intent.setType(mime);
                            intent.putExtra("android.intent.extra.STREAM", uri);
                            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            MainActivity.this.startActivity(Intent.createChooser(intent, "ابعت الصورة"));
                        } catch (Throwable th) {
                            Log.w(MainActivity.TAG, "shareImage chooser " + th);
                        }
                    }
                });
            } catch (Throwable th) {
                Log.w(MainActivity.TAG, "shareImage " + th);
            }
        }

        @JavascriptInterface
        public String localStatus() {
            try {
                return MainActivity.this.lm == null ? "{}" : MainActivity.this.lm.statusJson();
            } catch (Throwable unused) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void localStart() {
            try {
                if (MainActivity.this.lm != null) {
                    MainActivity.this.lm.start();
                }
            } catch (Throwable unused) {
            }
        }

        @JavascriptInterface
        public void localStop() {
            try {
                if (MainActivity.this.lm != null) {
                    MainActivity.this.lm.stop();
                }
            } catch (Throwable unused) {
            }
        }

        @JavascriptInterface
        public void localDownload() {
            try {
                if (MainActivity.this.lm != null) {
                    MainActivity.this.lm.download();
                }
            } catch (Throwable unused) {
            }
        }

        @JavascriptInterface
        public void localDelete() {
            try {
                if (MainActivity.this.lm != null) {
                    MainActivity.this.lm.deleteModel();
                }
            } catch (Throwable unused) {
            }
        }

        @JavascriptInterface
        public void saveFile(String name, String text) {
            try {
                String fileName = (name == null || name.trim().length() == 0) ? "chatxm-backup.json" : name.trim();
                fileName = fileName.replaceAll("[^A-Za-z0-9._-]", "");
                if (fileName.length() == 0) {
                    fileName = "chatxm-backup.json";
                }
                byte[] bytes = (text == null ? "" : text).getBytes("UTF-8");
                String where;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put("_display_name", fileName);
                    cv.put("mime_type", fileName.endsWith(".txt") ? "text/plain" : "application/json");
                    cv.put("relative_path", String.valueOf(Environment.DIRECTORY_DOWNLOADS) + "/ChatXm");
                    Uri target = MainActivity.this.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (target == null) {
                        throw new IllegalStateException("no target");
                    }
                    OutputStream os = MainActivity.this.getContentResolver().openOutputStream(target);
                    os.write(bytes);
                    os.flush();
                    os.close();
                    where = "التنزيلات/ChatXm/" + fileName;
                } else {
                    File dir = MainActivity.this.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) {
                        dir = MainActivity.this.getFilesDir();
                    }
                    if (!dir.exists()) {
                        dir.mkdirs();
                    }
                    File f = new File(dir, fileName);
                    FileOutputStream fos = new FileOutputStream(f);
                    fos.write(bytes);
                    fos.flush();
                    fos.close();
                    where = f.getAbsolutePath();
                }
                MainActivity.this.js("window.__savedFile&&window.__savedFile({ok:true,path:" + MainActivity.quote(where) + "})");
            } catch (Throwable th) {
                Log.w(MainActivity.TAG, "saveFile " + th);
                MainActivity.this.js("window.__savedFile&&window.__savedFile({ok:false})");
            }
        }

        private byte[] buildPdf(String text) throws Exception {
            PdfDocument doc = new PdfDocument();
            int pageW = 595;
            int pageH = 842;
            int margin = 36;
            int width = pageW - margin * 2;
            int usable = pageH - margin * 2;
            TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            tp.setTextSize(11.5f);
            tp.setColor(Color.BLACK);
            String body = text == null ? "" : text;
            int start = 0;
            int pageNo = 1;
            while (pageNo == 1 || start < body.length()) {
                PdfDocument.PageInfo info = new PdfDocument.PageInfo.Builder(pageW, pageH, pageNo).create();
                PdfDocument.Page page = doc.startPage(info);
                Canvas cv = page.getCanvas();
                StaticLayout sl = StaticLayout.Builder
                        .obtain(body, start, body.length(), tp, width)
                        .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                        .setTextDirection(TextDirectionHeuristics.RTL)
                        .setLineSpacing(2f, 1.25f)
                        .build();
                cv.save();
                cv.translate(margin, margin);
                cv.clipRect(0, 0, width, usable);
                sl.draw(cv);
                cv.restore();
                int lineH = sl.getLineCount() > 0 ? Math.max(1, sl.getLineBottom(0) - sl.getLineTop(0)) : 14;
                int linesFit = Math.max(1, usable / lineH);
                int nextLine = Math.min(linesFit, sl.getLineCount());
                if (nextLine >= sl.getLineCount()) {
                    start = body.length();
                } else {
                    start = start + sl.getLineStart(nextLine);
                }
                doc.finishPage(page);
                pageNo++;
                if (pageNo > 200) {
                    break;
                }
            }
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            doc.writeTo(bos);
            doc.close();
            return bos.toByteArray();
        }

        @JavascriptInterface
        public void printHtml(final String html) {
            if (html == null || html.trim().length() == 0) {
                return;
            }
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override // java.lang.Runnable
                public void run() {
                    try {
                        final WebView w = new WebView(MainActivity.this);
                        w.getSettings().setJavaScriptEnabled(false);
                        w.setWebViewClient(new WebViewClient() {
                            @Override // android.webkit.WebViewClient
                            public void onPageFinished(WebView view, String url) {
                                try {
                                    PrintManager pm = (PrintManager) MainActivity.this.getSystemService(Context.PRINT_SERVICE);
                                    PrintDocumentAdapter adapter = view.createPrintDocumentAdapter("ChatXm");
                                    PrintAttributes attrs = new PrintAttributes.Builder()
                                            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                            .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 600, 600))
                                            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                                            .build();
                                    pm.print("Chat Xm", adapter, attrs);
                                } catch (Throwable th) {
                                    Log.w(MainActivity.TAG, "printHtml print " + th);
                                }
                            }
                        });
                        w.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
                    } catch (Throwable th) {
                        Log.w(MainActivity.TAG, "printHtml " + th);
                    }
                }
            });
        }

        @JavascriptInterface
        public void savePdf(String name, String text) {
            try {
                String fileName = (name == null || name.trim().length() == 0) ? "chatxm-chat" : name.trim();
                fileName = fileName.replaceAll("[^A-Za-z0-9._-]", "");
                if (fileName.length() == 0) {
                    fileName = "chatxm-chat";
                }
                if (!fileName.endsWith(".pdf")) {
                    fileName = fileName + ".pdf";
                }
                byte[] bytes = buildPdf(text);
                String where;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put("_display_name", fileName);
                    cv.put("mime_type", "application/pdf");
                    cv.put("relative_path", String.valueOf(Environment.DIRECTORY_DOWNLOADS) + "/ChatXm");
                    Uri target = MainActivity.this.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (target == null) {
                        throw new IllegalStateException("no target");
                    }
                    OutputStream os = MainActivity.this.getContentResolver().openOutputStream(target);
                    os.write(bytes);
                    os.flush();
                    os.close();
                    where = "التنزيلات/ChatXm/" + fileName;
                } else {
                    File dir = MainActivity.this.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) {
                        dir = MainActivity.this.getFilesDir();
                    }
                    if (!dir.exists()) {
                        dir.mkdirs();
                    }
                    File f = new File(dir, fileName);
                    FileOutputStream fos = new FileOutputStream(f);
                    fos.write(bytes);
                    fos.flush();
                    fos.close();
                    where = f.getAbsolutePath();
                }
                MainActivity.this.js("window.__savedFile&&window.__savedFile({ok:true,path:" + MainActivity.quote(where) + "})");
            } catch (Throwable th) {
                Log.w(MainActivity.TAG, "savePdf " + th);
                MainActivity.this.js("window.__savedFile&&window.__savedFile({ok:false})");
            }
        }

        @JavascriptInterface
        public void saveImage(String str, String str2) {
            try {
                int indexOf = str.indexOf(44);
                if (indexOf > 0) {
                    str = str.substring(indexOf + 1);
                }
                byte[] decode = Base64.decode(str, 0);
                String str3 = String.valueOf(str2) + ".jpg";
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues contentValues = new ContentValues();
                    contentValues.put("_display_name", str3);
                    contentValues.put("mime_type", "image/jpeg");
                    contentValues.put("relative_path", String.valueOf(Environment.DIRECTORY_PICTURES) + "/ChatXm");
                    Uri insert = MainActivity.this.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, contentValues);
                    if (insert != null) {
                        OutputStream openOutputStream = MainActivity.this.getContentResolver().openOutputStream(insert);
                        openOutputStream.write(decode);
                        openOutputStream.flush();
                        openOutputStream.close();
                    }
                } else {
                    File file = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), MainActivity.TAG);
                    if (!file.exists()) {
                        file.mkdirs();
                    }
                    FileOutputStream fileOutputStream = new FileOutputStream(new File(file, str3));
                    fileOutputStream.write(decode);
                    fileOutputStream.flush();
                    fileOutputStream.close();
                }
                MainActivity.this.js("window.__saved&&window.__saved({ok:true})");
            } catch (Throwable unused) {
                MainActivity.this.js("window.__saved&&window.__saved({ok:false})");
            }
        }
    }

    @Override // android.app.Activity
    protected void onActivityResult(int i, int i2, Intent intent) {
        if (i == REQ_FILE) {
            Uri[] uriArr = null;
            if (i2 == -1 && intent != null) {
                if (intent.getData() != null) {
                    uriArr = new Uri[]{intent.getData()};
                } else if (intent.getClipData() != null) {
                    ClipData clipData = intent.getClipData();
                    uriArr = new Uri[clipData.getItemCount()];
                    for (int i3 = 0; i3 < clipData.getItemCount(); i3++) {
                        uriArr[i3] = clipData.getItemAt(i3).getUri();
                    }
                }
            }
            if (this.filePathCallback != null) {
                this.filePathCallback.onReceiveValue(uriArr);
                this.filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(i, i2, intent);
    }

    @Override // android.app.Activity
    public void onRequestPermissionsResult(int i, String[] strArr, int[] iArr) {
        super.onRequestPermissionsResult(i, strArr, iArr);
        if (i == REQ_MIC && iArr.length > 0 && iArr[0] == 0) {
            startListening();
        }
    }

    @Override // android.app.Activity, android.view.KeyEvent.Callback
    public boolean onKeyDown(int i, KeyEvent keyEvent) {
        if (i == 4) {
            final long currentTimeMillis = System.currentTimeMillis();
            final boolean z = currentTimeMillis - this.lastBack < 2000;
            runOnUiThread(new Runnable() { // from class: com.chatxm.app.MainActivity.6
                @Override // java.lang.Runnable
                public void run() {
                    try {
                        WebView webView = MainActivity.this.web;
                        final boolean z2 = z;
                        final long j = currentTimeMillis;
                        webView.evaluateJavascript("(window.__xm && window.__xm.back) ? window.__xm.back() : 'exit'", new ValueCallback<String>() { // from class: com.chatxm.app.MainActivity.6.1
                            @Override // android.webkit.ValueCallback
                            public void onReceiveValue(String str) {
                                if ((str != null ? str.replace("\"", "") : "").equals("handled")) {
                                    MainActivity.this.lastBack = 0L;
                                } else {
                                    if (!z2) {
                                        MainActivity.this.lastBack = j;
                                        try {
                                            Toast.makeText(MainActivity.this, "دوس رجوع تاني عشان تخرج", 0).show();
                                            return;
                                        } catch (Throwable unused) {
                                            return;
                                        }
                                    }
                                    MainActivity.this.finish();
                                }
                            }
                        });
                    } catch (Throwable unused) {
                        if (z) {
                            MainActivity.this.finish();
                        } else {
                            MainActivity.this.lastBack = currentTimeMillis;
                        }
                    }
                }
            });
            return true;
        }
        return super.onKeyDown(i, keyEvent);
    }

    @Override // android.app.Activity
    protected void onDestroy() {
        try {
            SpeechRecognizer speechRecognizer = this.sr;
            if (speechRecognizer != null) {
                speechRecognizer.destroy();
                this.sr = null;
            }
        } catch (Throwable unused) {
        }
        try {
            TextToSpeech textToSpeech = this.tts;
            if (textToSpeech != null) {
                textToSpeech.stop();
                this.tts.shutdown();
            }
        } catch (Throwable unused2) {
        }
        try {
            LocalModel localModel = this.lm;
            if (localModel != null) {
                localModel.stop();
            }
        } catch (Throwable unused3) {
        }
        try {
            WebView webView = this.web;
            if (webView != null) {
                webView.destroy();
            }
        } catch (Throwable unused4) {
        }
        super.onDestroy();
    }
}
