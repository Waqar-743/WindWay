package com.waqar.windway

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.Surface
import android.view.View
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import java.util.Locale

/** Full-screen landscape host that serves the bundled Windway game offline through WebViewAssetLoader. */
class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var errorOverlay: LinearLayout
    private lateinit var tiltDriver: TiltSensorDriver
    private lateinit var assetLoader: WebViewAssetLoader

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        // Lets the automatic device tests drive the debug build; release builds stay closed.
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        hideSystemBars()

        assetLoader = WebViewAssetLoader.Builder()
            .setDomain(APP_ASSET_DOMAIN)
            .addPathHandler("/assets/game/", OfflineAssetHandler(assets))
            .build()
        tiltDriver = TiltSensorDriver(this, { currentDisplayRotation() }) { value ->
            runOnUiThread { runScript("window.onWindwayTilt && window.onWindwayTilt(${value});") }
        }

        webView = buildWebView()
        errorOverlay = buildErrorOverlay()
        setContentView(FrameLayout(this).apply {
            setBackgroundColor(COLOR_INK)
            addView(webView, FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
            addView(errorOverlay, FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        })

        // Back pauses a drive or steps back through the menus; the web app decides.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = runScript("window.onWindwayBack && window.onWindwayBack();")
        })
        loadOfflineApp()
    }

    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN && ::webView.isInitialized && webView.keepScreenOn) {
            webView.requestUnbufferedDispatch(event)
        }
        return super.dispatchTouchEvent(event)
    }

    private fun setDriving(enabled: Boolean) {
        if (webView.keepScreenOn == enabled) return
        webView.keepScreenOn = enabled
        window.attributes = window.attributes.apply { preferredRefreshRate = if (enabled) 60f else 0f }
        if (getSystemService(PowerManager::class.java)?.isSustainedPerformanceModeSupported == true) {
            window.setSustainedPerformanceMode(enabled)
        }
    }

    private fun runScript(script: String) {
        if (::webView.isInitialized) webView.evaluateJavascript(script, null)
    }

    private fun hideSystemBars() {
        WindowInsetsControllerCompat(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildWebView(): WebView {
        val bridge = WindwayAndroidBridge(
            context = this,
            tiltDriver = tiltDriver,
            onKeepScreenOn = { enabled -> runOnUiThread { setDriving(enabled) } },
            onExitRequested = { runOnUiThread { finish() } },
        )
        return WebView(this).apply {
            setBackgroundColor(COLOR_INK)
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = false
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            }
            addJavascriptInterface(bridge, "WindwayAndroidHost")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    assetLoader.shouldInterceptRequest(request.url)

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val uri = request.url
                    if (isTrustedAppUri(uri)) return false
                    if (isCreditLink(uri)) runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                    return true
                }

                override fun onPageFinished(view: WebView, url: String?) = hideSystemBars()

                // A phone short of memory may stop the game's page. Open it again at the last saved gate
                // instead of letting Android close the app.
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    val now = SystemClock.elapsedRealtime()
                    Log.e(TAG, "The game page stopped.")
                    if (now - lastPageLoss < 15_000L) finish() else recreate()
                    lastPageLoss = now
                    return true
                }

                override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                    if (request.isForMainFrame) runOnUiThread { errorOverlay.visibility = View.VISIBLE }
                }
            }
        }
    }

    private fun buildErrorOverlay() = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        visibility = View.GONE
        setBackgroundColor(COLOR_INK)
        setPadding(dp(28), dp(28), dp(28), dp(28))
        addView(label(R.string.offline_error_title, COLOR_IVORY, 22f))
        addView(label(R.string.offline_error_message, COLOR_MUTED, 15f).apply { setPadding(0, dp(10), 0, dp(20)) })
        addView(Button(this@MainActivity).apply {
            setText(R.string.offline_error_retry)
            setBackgroundColor(COLOR_SUN)
            setTextColor(COLOR_INK)
            setPadding(dp(28), dp(14), dp(28), dp(14))
            setOnClickListener { loadOfflineApp() }
        })
    }

    private fun label(resId: Int, color: Int, sizeSp: Float) = TextView(this).apply {
        setText(resId)
        setTextColor(color)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
        gravity = Gravity.CENTER
    }

    private fun loadOfflineApp() {
        errorOverlay.visibility = View.GONE
        webView.loadUrl(APP_ENTRY_URL)
    }

    private fun isTrustedAppUri(uri: Uri) =
        uri.scheme == "https" && uri.host == APP_ASSET_DOMAIN && uri.path?.startsWith("/assets/game/") == true

    private fun isCreditLink(uri: Uri) =
        uri.scheme == "https" && (uri.host?.lowercase(Locale.ROOT) ?: "") in CREDIT_HOSTS

    @Suppress("DEPRECATION")
    private fun currentDisplayRotation(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) display?.rotation ?: Surface.ROTATION_90
        else windowManager.defaultDisplay.rotation

    private fun dp(value: Int) =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    override fun onPause() {
        tiltDriver.stop()
        runScript("window.onWindwayLifecycle && window.onWindwayLifecycle('pause');")
        if (::webView.isInitialized) webView.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        if (::webView.isInitialized) webView.onResume()
    }

    override fun onDestroy() {
        tiltDriver.stop()
        if (::webView.isInitialized) {
            setDriving(false)
            webView.destroy()
        }
        super.onDestroy()
    }

    companion object {
        private const val TAG = "Windway"
        private var lastPageLoss = -15_000L
        private const val APP_ASSET_DOMAIN = "appassets.androidplatform.net"
        private const val APP_ENTRY_URL = "https://$APP_ASSET_DOMAIN/assets/game/index.html?android=1"
        private val CREDIT_HOSTS = setOf("github.com", "creativecommons.org", "sketchfab.com")
        private val COLOR_INK = Color.parseColor("#0A2A3F")
        private val COLOR_IVORY = Color.parseColor("#FFF6DF")
        private val COLOR_MUTED = Color.parseColor("#C5D6DF")
        private val COLOR_SUN = Color.parseColor("#FFCF48")
    }
}
