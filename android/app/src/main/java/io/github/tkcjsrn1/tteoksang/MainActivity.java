package io.github.tkcjsrn1.tteoksang;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    @Override
    protected void load() {
        super.load();
        final String host = bridge.getConfig().getHostname();
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                // API fetch만 WebView의 HTTPS와 쿠키 처리에 맡깁니다. 화면과 JS는 앱 안에서 엽니다.
                if (!request.isForMainFrame() && "https".equals(uri.getScheme()) &&
                        host.equals(uri.getHost()) && uri.getPort() == -1 &&
                        uri.getPath() != null && uri.getPath().startsWith("/api/")) {
                    return null;
                }
                return super.shouldInterceptRequest(view, request);
            }
        });
    }
}
