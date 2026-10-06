package com.beulahcoop.app;

import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        
        // Add JavaScript interface for better Android integration
        getBridge().getWebView().addJavascriptInterface(new WebAppInterface(), "Android");
    }
    
    @Override
    public void onBackPressed() {
        WebView webView = getBridge().getWebView();
        
        // Get current URL to determine page
        String currentUrl = webView.getUrl();
        
        if (currentUrl != null) {
            if (currentUrl.contains("dashboard") || currentUrl.endsWith("/") || currentUrl.contains("index.html")) {
                // On dashboard - show exit confirmation
                showExitConfirmation();
            } else if (currentUrl.contains("loans") || currentUrl.contains("savings") || 
                       currentUrl.contains("deposits") || currentUrl.contains("shares") || 
                       currentUrl.contains("profile")) {
                // On module pages - go to dashboard using relative path
                webView.loadUrl("https://localhost/dashboard.html");
            } else {
                // Default - use WebView back if available, otherwise go to dashboard
                if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    webView.loadUrl("https://localhost/dashboard.html");
                }
            }
        } else {
            // Fallback to default behavior
            super.onBackPressed();
        }
    }
    
    private void showExitConfirmation() {
        new android.app.AlertDialog.Builder(this)
            .setTitle("Exit App")
            .setMessage("Exit Beaulah Cooperative app?")
            .setPositiveButton("Yes", (dialog, which) -> {
                finishAffinity(); // Close the app completely
            })
            .setNegativeButton("No", (dialog, which) -> {
                // Do nothing - stay on dashboard
            })
            .show();
    }
    
    // JavaScript interface class
    public class WebAppInterface {
        @JavascriptInterface
        public void closeApp() {
            // Close the app when called from JavaScript
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    finishAffinity(); // This closes the app completely
                }
            });
        }
        
        @JavascriptInterface
        public void showToast(String message) {
            // Optional: Show toast messages from JavaScript
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    android.widget.Toast.makeText(MainActivity.this, message, android.widget.Toast.LENGTH_SHORT).show();
                }
            });
        }
    }
}
