package com.chatxm.app;

import android.app.Activity;
import android.app.ActivityManager;
import android.os.Build;
import android.webkit.WebView;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import org.json.JSONObject;

/* loaded from: /tmp/apk/classes.dex */
public class LocalModel {
    static final String M15 = "qwen2.5-1.5b-instruct-q4_k_m.gguf";
    static final String M3 = "qwen2.5-3b-instruct-q4_k_m.gguf";
    public static final int PORT = 8123;
    static final long S15 = 1117320736;
    static final long S3 = 2104932768;
    private static final String TAG = "ChatXmLocal";
    static final String U15 = "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf";
    static final String U3 = "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf";
    private final Activity act;
    private final WebView web;
    private Process proc = null;
    private volatile boolean starting = false;
    private volatile String lastError = "";
    private volatile int progress = -1;
    private volatile double tokPerSec = 0.0d;

    public LocalModel(Activity activity, WebView webView) {
        this.act = activity;
        this.web = webView;
    }

    public long totalRam() {
        try {
            ActivityManager activityManager = (ActivityManager) this.act.getSystemService("activity");
            ActivityManager.MemoryInfo memoryInfo = new ActivityManager.MemoryInfo();
            activityManager.getMemoryInfo(memoryInfo);
            return memoryInfo.totalMem;
        } catch (Throwable unused) {
            return 0L;
        }
    }

    public boolean useBig() {
        return totalRam() >= 6442450944L;
    }

    public String modelName() {
        return useBig() ? M3 : M15;
    }

    public long modelSize() {
        return useBig() ? S3 : S15;
    }

    public String modelUrl() {
        return useBig() ? U3 : U15;
    }

    public File modelFile() {
        File file = new File(this.act.getFilesDir(), "models");
        if (!file.exists()) {
            file.mkdirs();
        }
        return new File(file, modelName());
    }

    public boolean present() {
        File modelFile = modelFile();
        return modelFile.exists() && modelFile.length() > modelSize() - 8388608;
    }

    public boolean running() {
        Process process = this.proc;
        return process != null && process.isAlive();
    }

    public String statusJson() {
        JSONObject jSONObject = new JSONObject();
        try {
            jSONObject.put("ram", totalRam());
            jSONObject.put("tier", useBig() ? "3B" : "1.5B");
            jSONObject.put("model", modelName());
            jSONObject.put("size", modelSize());
            jSONObject.put("have", present());
            jSONObject.put("haveBytes", modelFile().exists() ? modelFile().length() : 0L);
            jSONObject.put("running", running());
            jSONObject.put("starting", this.starting);
            jSONObject.put("port", PORT);
            jSONObject.put("progress", this.progress);
            jSONObject.put("tps", this.tokPerSec);
            jSONObject.put("error", this.lastError);
            jSONObject.put("abi", (Build.SUPPORTED_ABIS == null || Build.SUPPORTED_ABIS.length <= 0) ? "" : Build.SUPPORTED_ABIS[0]);
        } catch (Throwable unused) {
        }
        return jSONObject.toString();
    }

    public void setTps(double d) {
        this.tokPerSec = d;
    }

    public void download() {
        if (this.progress >= 0) {
            return;
        }
        this.progress = 0;
        this.lastError = "";
        emit("xmLocalProgress", "{\"progress\":0}");
        new Thread(new Runnable() {
            @Override // java.lang.Runnable
            public void run() {
                HttpURLConnection conn = null;
                FileOutputStream out = null;
                File tmp = new File(modelFile().getAbsolutePath() + ".part");
                try {
                    long total = modelSize();
                    File target = modelFile();
                    File dir = target.getParentFile();
                    if (dir != null && !dir.exists()) {
                        dir.mkdirs();
                    }
                    conn = (HttpURLConnection) new URL(modelUrl()).openConnection();
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(30000);
                    conn.setInstanceFollowRedirects(true);
                    conn.setRequestProperty("User-Agent", "ChatXm-Android");
                    int code = conn.getResponseCode();
                    if (code < 200 || code >= 300) {
                        throw new IOException("http " + code);
                    }
                    long len = conn.getContentLength();
                    if (len > 0) {
                        total = len;
                    }
                    out = new FileOutputStream(tmp);
                    InputStream in = conn.getInputStream();
                    byte[] buf = new byte[131072];
                    long got = 0;
                    long last = 0;
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        got += n;
                        long now = System.currentTimeMillis();
                        if (now - last > 250) {
                            last = now;
                            int pct = (int) Math.min(99L, (got * 100) / Math.max(1L, total));
                            if (pct != progress) {
                                progress = pct;
                                emit("xmLocalProgress", "{\"progress\":" + pct + "}");
                            }
                        }
                    }
                    out.flush();
                    out.close();
                    out = null;
                    in.close();
                    if (tmp.length() < total - 8388608L) {
                        throw new IOException("short download");
                    }
                    if (target.exists()) {
                        target.delete();
                    }
                    if (!tmp.renameTo(target)) {
                        throw new IOException("rename failed");
                    }
                    progress = -1;
                    emit("xmLocalProgress", "{\"progress\":-1}");
                    emit("xmLocalReady", "{\"ok\":true}");
                } catch (Throwable th) {
                    progress = -1;
                    lastError = th.getMessage() == null ? String.valueOf(th) : th.getMessage();
                    try {
                        if (tmp.exists()) {
                            tmp.delete();
                        }
                    } catch (Throwable ignore) {
                    }
                    emit("xmLocalProgress", "{\"progress\":-1}");
                    emit("xmLocalError", "{\"error\":\"" + esc(lastError) + "\"}");
                } finally {
                    if (out != null) {
                        try {
                            out.close();
                        } catch (Throwable ignore2) {
                        }
                    }
                    if (conn != null) {
                        conn.disconnect();
                    }
                }
            }
        }).start();
    }

    public void deleteModel() {
        stop();
        try {
            File modelFile = modelFile();
            if (modelFile.exists()) {
                modelFile.delete();
            }
        } catch (Throwable unused) {
        }
        this.lastError = "";
        emit("xmLocalReady", "{\"ok\":true}");
    }

    public void start() {
        if (running() || this.starting) {
            return;
        }
        if (!present()) {
            this.lastError = "no model file";
            emit("xmLocalError", "{\"error\":\"no_model\"}");
        } else {
            this.starting = true;
            this.lastError = "";
            new Thread(new Runnable() { // from class: com.chatxm.app.LocalModel.2
                @Override // java.lang.Runnable
                public void run() {
                    int responseCode = 0;
                    try {
                        String str = String.valueOf(LocalModel.this.act.getApplicationInfo().nativeLibraryDir) + "/libllamaserver.so";
                        File file = new File(str);
                        if (!file.exists()) {
                            throw new IOException("binary missing");
                        }
                        boolean z = true;
                        file.setExecutable(true);
                        ArrayList arrayList = new ArrayList();
                        arrayList.add(str);
                        arrayList.add("-m");
                        arrayList.add(LocalModel.this.modelFile().getAbsolutePath());
                        arrayList.add("--host");
                        arrayList.add("127.0.0.1");
                        arrayList.add("--port");
                        arrayList.add(String.valueOf(LocalModel.PORT));
                        arrayList.add("-c");
                        arrayList.add(LocalModel.this.useBig() ? "3072" : "2048");
                        arrayList.add("-t");
                        arrayList.add(String.valueOf(Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors()))));
                        arrayList.add("--no-webui");
                        arrayList.add("-np");
                        arrayList.add("1");
                        ProcessBuilder processBuilder = new ProcessBuilder(arrayList);
                        processBuilder.directory(LocalModel.this.act.getFilesDir());
                        processBuilder.redirectErrorStream(true);
                        LocalModel.this.proc = processBuilder.start();
                        LocalModel localModel = LocalModel.this;
                        localModel.drain(localModel.proc);
                        for (int i = 0; i < 90 && LocalModel.this.proc.isAlive(); i++) {
                            try {
                                HttpURLConnection httpURLConnection = (HttpURLConnection) new URL("http://127.0.0.1:8123/health").openConnection();
                                httpURLConnection.setConnectTimeout(800);
                                httpURLConnection.setReadTimeout(800);
                                responseCode = httpURLConnection.getResponseCode();
                                httpURLConnection.disconnect();
                            } catch (Throwable unused) {
                            }
                            if (responseCode == 200) {
                                break;
                            }
                            Thread.sleep(1000L);
                        }
                        z = false;
                        LocalModel.this.starting = false;
                        if (!z) {
                            LocalModel.this.lastError = "server did not answer";
                            LocalModel.this.stop();
                            LocalModel.this.emit("xmLocalError", "{\"error\":\"start_failed\"}");
                        } else {
                            LocalModel localModel2 = LocalModel.this;
                            StringBuilder sb = new StringBuilder("{\"port\":8123,\"tier\":\"");
                            sb.append(LocalModel.this.useBig() ? "3B" : "1.5B");
                            sb.append("\"}");
                            localModel2.emit("xmLocalUp", sb.toString());
                        }
                    } catch (Throwable th) {
                        LocalModel.this.starting = false;
                        LocalModel.this.lastError = String.valueOf(th.getMessage());
                        LocalModel.this.emit("xmLocalError", "{\"error\":\"" + LocalModel.esc(LocalModel.this.lastError) + "\"}");
                    }
                }
            }).start();
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void drain(final Process process) {
        new Thread(new Runnable() { // from class: com.chatxm.app.LocalModel.3
            @Override // java.lang.Runnable
            public void run() {
                try {
                    do {
                    } while (process.getInputStream().read(new byte[4096]) > 0);
                } catch (Throwable unused) {
                }
            }
        }).start();
    }

    public void stop() {
        try {
            Process process = this.proc;
            if (process != null) {
                process.destroy();
                this.proc = null;
            }
        } catch (Throwable unused) {
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void emit(final String str, final String str2) {
        try {
            this.act.runOnUiThread(new Runnable() { // from class: com.chatxm.app.LocalModel.4
                @Override // java.lang.Runnable
                public void run() {
                    try {
                        LocalModel.this.web.evaluateJavascript("window." + str + " && window." + str + "(" + str2 + ");", null);
                    } catch (Throwable unused) {
                    }
                }
            });
        } catch (Throwable unused) {
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String esc(String str) {
        return str == null ? "" : str.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", " ");
    }
}
