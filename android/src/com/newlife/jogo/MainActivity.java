package com.newlife.jogo;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.widget.Toast;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Window;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.ByteArrayInputStream;
import java.io.SequenceInputStream;
import java.security.DigestInputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import org.json.JSONObject;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * NewLife para Android: o jogo inteiro roda numa WebView e funciona offline.
 * Sempre que o app abre, ele confere no site se existe uma versão mais nova do jogo; se existir,
 * baixa, guarda no armazenamento do app e recarrega. O progresso não muda de lugar: a página é
 * sempre aberta com o mesmo endereço base, então o armazenamento local continua o mesmo.
 */
public class MainActivity extends Activity {
    private static final String SITE = "https://madeiragab.github.io/newlife/";
    private static final String BASE_URL = "file:///android_asset/index.html";
    private WebView web;
    private String loadedVer = "";
    /** Versão baixada do site que está aberta agora (null = a que veio no app). */
    private volatile File servedFile = null;
    private boolean checked = false;
    private long startedAt = 0;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#2E6BFF"));
        w.setNavigationBarColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#2E6BFF"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(false); // a música da tela de atualização toca sozinha
        web.setWebViewClient(new WebViewClient() {
            private boolean externalEmail(String url) {
                if (url == null || !url.startsWith("mailto:")) return false;
                try { startActivity(new Intent(Intent.ACTION_SENDTO, Uri.parse(url))); }
                catch (android.content.ActivityNotFoundException ex) {
                    Toast.makeText(MainActivity.this, "Nenhum app de e-mail encontrado. Use Copiar meu texto no feedback.", Toast.LENGTH_LONG).show();
                }
                return true;
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) { return externalEmail(url); }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) { return externalEmail(request.getUrl().toString()); }
            // A versão baixada é entregue no mesmo endereço do jogo embutido, direto do arquivo, sem passar
            // o HTML inteiro (dezenas de MB) como String: isso estourava a memória e fechava o app.
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                File f = servedFile;
                if (f == null || !request.isForMainFrame() || !BASE_URL.equals(request.getUrl().toString())) return null;
                try { return new WebResourceResponse("text/html", "UTF-8", openGame(f)); }
                catch (Exception e) { return null; }
            }
            @Override
            public void onPageFinished(WebView v, String url) {
                v.evaluateJavascript("window.NL_MAILTO39=true;", null);
                // só procura atualização depois que o jogo carregou: assim a rodinha de progresso aparece
                if (!checked) { checked = true; checkUpdate(); }
            }
        });
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        setContentView(web);
        loadGame();
    }

    // ---------- versão ----------
    private File gameFile() { return new File(getFilesDir(), "game.html"); }
    private SharedPreferences prefs() { return getSharedPreferences("newlife", MODE_PRIVATE); }

    private String bundledVer() {
        try {
            return new String(readAll(getAssets().open("version.txt")), "UTF-8").trim();
        } catch (Exception e) { return ""; }
    }

    private static String hex(byte[] digest) {
        StringBuilder out = new StringBuilder();
        for (byte b : digest) out.append(String.format("%02x", b & 255));
        return out.toString();
    }
    /** SHA-256 do arquivo lido aos poucos (o jogo tem dezenas de MB; nunca vai inteiro para a memória). */
    private static String shaFile(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new FileInputStream(f);
        try { byte[] buf = new byte[65536]; int n; while ((n = in.read(buf)) > 0) md.update(buf, 0, n); }
        finally { in.close(); }
        return hex(md.digest());
    }
    /** Começo do arquivo, onde fica o carimbo NL_VER. */
    private static String head(File f, int max) throws Exception {
        InputStream in = new FileInputStream(f);
        try { byte[] buf = new byte[max]; int got = 0, n; while (got < max && (n = in.read(buf, got, max - got)) > 0) got += n; return new String(buf, 0, got, "UTF-8"); }
        finally { in.close(); }
    }
    private boolean valid(File f, String ver, String hash) {
        try { return f.exists() && f.length() > 100000 && !ver.isEmpty() && head(f, 8000).contains("NL_VER='"+ver+"'") && (hash.isEmpty() || shaFile(f).equals(hash)); }
        catch (Exception e) { return false; }
    }
    /** Abre o arquivo do jogo tirando o marcador do modo Windows, que fica no começo da página. */
    private static InputStream openGame(File f) throws Exception {
        InputStream in = new FileInputStream(f);
        byte[] buf = new byte[16384]; int got = 0, n;
        while (got < buf.length && (n = in.read(buf, got, buf.length - got)) > 0) got += n;
        String h = new String(buf, 0, got, "ISO-8859-1").replace("<script>window.DESKTOP=1</script>", "");
        return new SequenceInputStream(new ByteArrayInputStream(h.getBytes("ISO-8859-1")), in);
    }
    private static void copy(File from, File to) throws Exception {
        InputStream in = new FileInputStream(from); FileOutputStream out = new FileOutputStream(to);
        try { byte[] buf = new byte[65536]; int n; while ((n = in.read(buf)) > 0) out.write(buf, 0, n); out.getFD().sync(); }
        finally { in.close(); out.close(); }
    }
    private String downloadedVer() { return gameFile().exists() ? prefs().getString("ver", "") : ""; }

    /** Abre a versão mais nova que existir no aparelho: a baixada do site ou a que veio no app. */
    private void loadGame() {
        String b = bundledVer(), d = downloadedVer();
        if (!valid(gameFile(), d, prefs().getString("sha", ""))) {
            File bak = new File(getFilesDir(), "game.bak");
            String bv = prefs().getString("bakVer", ""), bh = prefs().getString("bakSha", "");
            if (valid(bak, bv, bh)) {
                try { copy(bak, gameFile()); prefs().edit().putString("ver",bv).putString("sha",bh).commit(); d=bv; }
                catch (Exception e) { d=""; }
            } else d="";
        }
        if (d.length() > 0 && d.compareTo(b) > 0) {
            servedFile = gameFile();
            loadedVer = d;
            web.loadUrl(BASE_URL);
            return;
        }
        servedFile = null;
        loadedVer = b;
        web.loadUrl(BASE_URL);
    }

    // ---------- atualização automática ----------
    private void checkUpdate() {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String json = new String(get(SITE + "version.json?t=" + System.currentTimeMillis(), 8000), "UTF-8");
                    Matcher mv = Pattern.compile("\"v\"\\s*:\\s*\"(\\d+)\"").matcher(json);
                    if (!mv.find()) return;
                    final String remote = mv.group(1);
                    if (remote.compareTo(loadedVer) <= 0) return;
                    Matcher ms = Pattern.compile("\"size\"\\s*:\\s*(\\d+)").matcher(json);
                    final long size = ms.find() ? Long.parseLong(ms.group(1)) : 2500000L;
                    startedAt = System.currentTimeMillis();
                    progress(remote, 0);
                    File tmp = new File(getFilesDir(), "game.tmp");
                    String got = download(SITE + "app.html?t=" + System.currentTimeMillis(), remote, size, tmp);
                    String hash = new JSONObject(json).getString("sha256");
                    if (tmp.length() != size || !hash.matches("[0-9a-f]{64}") || !got.equals(hash)) { tmp.delete(); throw new Exception("Integridade inválida"); }
                    if (tmp.length() < 100000 || !head(tmp, 8000).contains("NL_VER='" + remote + "'")) { tmp.delete(); return; }
                    if (valid(gameFile(), downloadedVer(), prefs().getString("sha", ""))) {
                        copy(gameFile(), new File(getFilesDir(), "game.bak"));
                        prefs().edit().putString("bakVer", downloadedVer()).putString("bakSha", prefs().getString("sha", "")).commit();
                    }
                    servedFile = null; // o arquivo vai ser trocado: até recarregar, nada lê dele
                    prefs().edit().putString("ver", remote).putString("sha", hash).commit();
                    if (!tmp.renameTo(gameFile())) throw new Exception("Instalação interrompida");
                    // a rodinha aparece girando pelo menos uma volta, mesmo com download rápido
                    long wait = Math.max(1200, 2500 - (System.currentTimeMillis() - startedAt));
                    try { Thread.sleep(wait); } catch (InterruptedException ie) { }
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            // salva o jogo atual e abre a versão nova
                            web.evaluateJavascript("try{save()}catch(e){}", new ValueCallback<String>() {
                                @Override
                                public void onReceiveValue(String v) { loadGame(); }
                            });
                        }
                    });
                } catch (Exception e) { runOnUiThread(new Runnable(){public void run(){web.evaluateJavascript("typeof UPD!=='undefined'&&UPD&&UPD.close('Atualização não instalada. Continuando com a versão atual.')",null);}}); }
            }
        }).start();
    }

    /** Avisa a tela de atualização do jogo (anel de progresso) em que ponto está o download. */
    private void progress(final String ver, final double p) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() { web.evaluateJavascript("window.nlUpdVer='" + ver + "';window.nlUpd&&nlUpd(" + p + ")", null); }
        });
    }

    /** Baixa direto para o arquivo, calculando o SHA-256 no caminho; devolve o hash. */
    private String download(String url, String ver, long size, File dest) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(60000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new Exception("http " + c.getResponseCode());
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            InputStream in = new DigestInputStream(c.getInputStream(), md);
            FileOutputStream out = new FileOutputStream(dest);
            try {
                byte[] buf = new byte[65536];
                int n; long got = 0; long last = 0;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n); got += n;
                    if (got - last > size / 40) { last = got; progress(ver, Math.min(0.99, (double) got / size)); }
                }
                out.getFD().sync();
            } finally { in.close(); out.close(); }
            progress(ver, 1);
            return hex(md.digest());
        } finally { c.disconnect(); }
    }

    private static byte[] get(String url, int timeout) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(timeout);
        c.setReadTimeout(timeout);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        try {
            if (c.getResponseCode() != 200) throw new Exception("http " + c.getResponseCode());
            return readAll(c.getInputStream());
        } finally { c.disconnect(); }
    }

    private static byte[] readAll(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        return b.toByteArray();
    }

    // ---------- ciclo de vida ----------
    @Override
    protected void onPause() {
        super.onPause();
        // garante que o último ano jogado foi gravado antes do app ir para o fundo
        web.evaluateJavascript("try{save()}catch(e){}", null);
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("(window.androidBack&&window.androidBack())?'1':'0'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (v == null || !v.contains("1")) MainActivity.super.onBackPressed();
            }
        });
    }
}
