package ph.miso.pos;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.widget.Toast;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final String HOST = "miso.local";
    private static final int SAVE_CSV = 31;
    private WebView web;
    private TextToSpeech tts;
    private boolean ttsReady;
    private String pendingCsv;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(8,124,80));
        getWindow().setNavigationBarColor(Color.rgb(8,124,80));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(247,239,228));
        setContentView(web);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setSupportMultipleWindows(false);
        web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isLocal(request.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!isLocal(uri)) return emptyResponse();
                String path = uri.getPath();
                if (path == null || path.equals("/")) path="/index.html";
                if (path.contains("..") || !path.startsWith("/")) return emptyResponse();
                try {
                    InputStream stream = getAssets().open("www" + path);
                    return new WebResourceResponse(mime(path), path.endsWith(".ttf") || path.endsWith(".png") ? null : "UTF-8", stream);
                } catch (Exception ex) { return emptyResponse(); }
            }
        });
        web.addJavascriptInterface(new Bridge(), "MisoAndroid");
        tts = new TextToSpeech(this, status -> {
            if(status == TextToSpeech.SUCCESS && tts != null) {
                ttsReady = tts.setLanguage(Locale.US) >= TextToSpeech.LANG_AVAILABLE;
            }
        });
        web.loadUrl("https://" + HOST + "/index.html");
    }
    private boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPort()==-1;
    }
    private WebResourceResponse emptyResponse() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", java.util.Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
    private String mime(String path) {
        if(path.endsWith(".html"))return "text/html";
        if(path.endsWith(".js"))return "application/javascript";
        if(path.endsWith(".css"))return "text/css";
        if(path.endsWith(".json"))return "application/json";
        if(path.endsWith(".svg"))return "image/svg+xml";
        if(path.endsWith(".png"))return "image/png";
        if(path.endsWith(".ttf"))return "font/ttf";
        return "application/octet-stream";
    }
    private class Bridge {
        @JavascriptInterface public void saveCsv(String name, String text) {
            if(text==null || text.length()>10000000) return;
            runOnUiThread(() -> {
                if(pendingCsv!=null) return;
                pendingCsv=text;
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("text/csv");
                intent.putExtra(Intent.EXTRA_TITLE, name.replaceAll("[^A-Za-z0-9_.-]","_"));
                try { startActivityForResult(intent,SAVE_CSV); }
                catch(Exception e){pendingCsv=null;Toast.makeText(MainActivity.this,"No file picker available.",Toast.LENGTH_LONG).show();}
            });
        }
        @JavascriptInterface public void speak(String text) {
            if(text==null || text.length()>200) return;
            runOnUiThread(() -> {
                if(ttsReady) tts.speak(text,TextToSpeech.QUEUE_FLUSH,null,"miso-order");
            });
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request!=SAVE_CSV) return;
        String content=pendingCsv;pendingCsv=null;
        if(result!=RESULT_OK || data==null || content==null)return;
        try(OutputStream out=getContentResolver().openOutputStream(data.getData())) {
            if(out==null)throw new IllegalStateException("No output");
            out.write(content.getBytes(StandardCharsets.UTF_8));
            Toast.makeText(this,"Report saved",Toast.LENGTH_SHORT).show();
        } catch(Exception ex) {Toast.makeText(this,"Could not save report",Toast.LENGTH_LONG).show();}
    }
    @Override public void onBackPressed() {
        if(web!=null)web.evaluateJavascript("(function(){var q=window.__bbposQA;if(q){var s=q.state();if(s.view==='pay'){q.go('counter');return;}if(s.view==='receipt'){document.getElementById('btn-receipt-close').click();return;}q.go('counter');}})();",null);
    }
    @Override protected void onDestroy() {
        if(tts!=null){tts.stop();tts.shutdown();}
        if(web!=null){web.removeJavascriptInterface("MisoAndroid");web.destroy();}
        super.onDestroy();
    }
}
