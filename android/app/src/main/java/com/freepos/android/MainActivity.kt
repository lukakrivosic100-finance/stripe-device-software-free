package com.freepos.android

import android.Manifest
import android.app.AlertDialog
import android.location.LocationManager
import android.provider.Settings
import android.widget.Toast
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.nfc.NfcAdapter
import android.content.pm.PackageManager
import android.webkit.WebResourceRequest
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.stripe.stripeterminal.Terminal
import com.stripe.stripeterminal.external.OfflineMode
import com.stripe.stripeterminal.external.models.CollectPaymentIntentConfiguration
import com.stripe.stripeterminal.external.models.ConfirmPaymentIntentConfiguration
import com.stripe.stripeterminal.external.models.ConnectionConfiguration
import com.stripe.stripeterminal.external.models.ConnectionStatus
import com.stripe.stripeterminal.external.models.DiscoveryConfiguration
import com.stripe.stripeterminal.external.models.LocaleConfig
import com.stripe.stripeterminal.external.models.TapUseCase
import com.stripe.stripeterminal.external.models.TerminalException
import com.stripe.stripeterminal.ktx.connectReader
import com.stripe.stripeterminal.ktx.discoverReaders
import com.stripe.stripeterminal.ktx.processPaymentIntent
import com.stripe.stripeterminal.ktx.retrievePaymentIntent
import com.stripe.stripeterminal.log.LogLevel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private var pendingItemsJson: String? = null
    private var pendingToken: String? = null
    private var paymentRunning = false

    private val locationPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val items = pendingItemsJson
        val token = pendingToken
        pendingItemsJson = null
        pendingToken = null
        if (granted && items != null && token != null) {
            Toast.makeText(this, "Location permission granted. Connecting to Stripe…", Toast.LENGTH_LONG).show()
            val locationManager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
            if (!locationManager.isLocationEnabled) {
                AlertDialog.Builder(this)
                    .setTitle("Turn on location services")
                    .setMessage("Stripe Terminal needs your phone's location services switched on while connecting to Tap to Pay.")
                    .setPositiveButton("Open settings") { _, _ ->
                        startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
                    }
                    .setNegativeButton("Cancel", null)
                    .show()
                sendResult(false, "Location permission is granted, but Android location services are switched off.")
            } else {
                startNativePayment(items, token)
            }
        } else if (!granted) {
            sendResult(false, "Location permission was not granted. Stripe Terminal cannot connect without it.")
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.textZoom = 100
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = false
            settings.setSupportZoom(false)
            settings.builtInZoomControls = false
            settings.displayZoomControls = false
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val uri = request.url
                    if (uri.host == "stripe-device-software-free.lukakrivosic100.workers.dev") return false
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(uri.toString())))
                    return true
                }
            }
            addJavascriptInterface(FreePOSBridge(), "FreePOSNative")
        }
        setContentView(webView)
        webView.loadUrl(POS_URL)
    }

    inner class FreePOSBridge {
        @JavascriptInterface
        fun startTapToPay(itemsJson: String, authToken: String) {
            runOnUiThread {
                if (paymentRunning) {
                    sendResult(false, "A Tap to Pay payment is already in progress.")
                    return@runOnUiThread
                }
                if (authToken.isBlank()) {
                    sendResult(false, "Please sign in to FreePOS again.")
                    return@runOnUiThread
                }
                showMessage("Checking NFC and Stripe Tap to Pay on this phone…")
                if (!packageManager.hasSystemFeature(PackageManager.FEATURE_NFC)) {
                    sendResult(false, "This phone does not report NFC support.")
                    return@runOnUiThread
                }
                if (NfcAdapter.getDefaultAdapter(this@MainActivity)?.isEnabled != true) {
                    sendResult(false, "NFC is switched off. Turn on NFC in Android Settings, then try again.")
                    return@runOnUiThread
                }
                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.ACCESS_COARSE_LOCATION)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED
                ) {
                    pendingItemsJson = itemsJson
                    pendingToken = authToken
                    locationPermission.launch(Manifest.permission.ACCESS_COARSE_LOCATION)
                    return@runOnUiThread
                }
                startNativePayment(itemsJson, authToken)
            }
        }
    }

    private fun startNativePayment(itemsJson: String, authToken: String) {
        if (paymentRunning) return
        paymentRunning = true
        getSharedPreferences("freepos", Context.MODE_PRIVATE).edit().putString("token", authToken).apply()
        lifecycleScope.launch {
            try {
                val items = JSONArray(itemsJson)
                if (items.length() == 0) throw IllegalArgumentException("Your basket is empty.")
                val validItems = JSONArray()
                for (i in 0 until items.length()) {
                    val item = items.getJSONObject(i)
                    val id = item.optString("id")
                    val quantity = item.optInt("quantity")
                    if (id.isBlank() || quantity < 1) throw IllegalArgumentException("Your basket contains an invalid item.")
                    validItems.put(JSONObject().put("id", id).put("quantity", quantity))
                }

                showMessage("Connecting to Stripe Tap to Pay…")
                initializeTerminal()
                ensureReaderConnected()

                val modeData = withContext(Dispatchers.IO) {
                    getJson("/settings/stripe-mode", authToken)
                }
                if (modeData.optString("mode") == "live") {
                    throw IllegalStateException("Stripe Tap to Pay reader connected successfully. Payments are paused because FreePOS is in Live mode. Switch to Test mode before testing a card. No payment has been created or charged.")
                }

                showMessage("Preparing secure test payment…")
                val intentData = withContext(Dispatchers.IO) {
                    postJson(
                        "/terminal/payment-intent",
                        JSONObject().put("items", validItems),
                        authToken
                    )
                }
                val clientSecret = intentData.optString("client_secret")
                if (clientSecret.isBlank()) throw IllegalStateException("Stripe did not return a payment intent.")

                showMessage("Tap the customer's card or phone on the back of this device.")
                val paymentIntent = Terminal.getInstance().retrievePaymentIntent(clientSecret)
                val processed = Terminal.getInstance().processPaymentIntent(
                    intent = paymentIntent,
                    collectConfig = CollectPaymentIntentConfiguration.Builder().skipTipping(true).build(),
                    confirmConfig = ConfirmPaymentIntentConfiguration.Builder().build()
                )
                if (processed.status?.name == "SUCCEEDED") {
                    val confirmation = withContext(Dispatchers.IO) {
                        postJson(
                            "/terminal/confirm",
                            JSONObject().put("payment_intent_id", processed.id),
                            authToken
                        )
                    }
                    if (!confirmation.optBoolean("ok")) {
                        sendResult(true, "Stripe approved the payment, but FreePOS could not confirm the sale record. Do not charge again; check Sales and your Stripe Dashboard.", false)
                        return@launch
                    }
                    sendResult(true, "Payment approved by Stripe and recorded in FreePOS.", true)
                } else {
                    sendResult(false, "Payment did not complete. Status: ${processed.status}")
                }
            } catch (error: Exception) {
                val tokenError = getSharedPreferences("freepos", Context.MODE_PRIVATE)
                    .getString("last_connection_token_error", null)
                val message = if (tokenError != null) {
                    "Connection-token request failed: $tokenError"
                } else when (error) {
                    is TerminalException -> error.errorMessage + (error.cause?.message?.let { " ($it)" } ?: "")
                    else -> error.message ?: "Tap to Pay could not complete this payment."
                }
                sendResult(false, message)
            } finally {
                paymentRunning = false
            }
        }
    }

    @OptIn(OfflineMode::class)
    private fun initializeTerminal() {
        if (!Terminal.isInitialized()) {
            Terminal.init(
                applicationContext,
                LogLevel.VERBOSE,
                FreePOSConnectionTokenProvider(this),
                FreePOSTerminalListener,
                FreePOSOfflineListener,
                LocaleConfig.HardcodedLocale.Builder("en-GB").build()
            )
        }
    }

    private suspend fun ensureReaderConnected() {
        if (Terminal.getInstance().connectionStatus == ConnectionStatus.CONNECTED) return
        val discovered = withTimeout(30000) {
            Terminal.getInstance().discoverReaders(
                DiscoveryConfiguration.TapToPayDiscoveryConfiguration(isSimulated = false)
            ).first { it.isNotEmpty() }
        }
        val reader = discovered.firstOrNull()
            ?: throw IllegalStateException("Stripe did not find a Tap to Pay reader on this phone.")

        val configuration = ConnectionConfiguration.TapToPayConnectionConfiguration(
            useCase = TapUseCase.Pay(STRIPE_LOCATION_ID),
            autoReconnectOnUnexpectedDisconnect = true,
            tapToPayReaderListener = FreePOSTapToPayReaderListener
        )
        Terminal.getInstance().connectReader(reader, configuration)
    }

    private fun getJson(path: String, token: String): JSONObject {
        var connection: HttpURLConnection? = null
        try {
            connection = (URL(FreePOSConnectionTokenProvider.API_BASE + path).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 15000
                readTimeout = 15000
                setRequestProperty("Authorization", "Bearer $token")
            }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val response = stream.bufferedReader().use { it.readText() }
            val json = JSONObject(response)
            if (code !in 200..299) throw IllegalStateException(json.optString("error", "FreePOS could not check Stripe mode."))
            return json
        } finally {
            connection?.disconnect()
        }
    }

    private fun postJson(path: String, body: JSONObject, token: String): JSONObject {
        var connection: HttpURLConnection? = null
        try {
            connection = (URL(FreePOSConnectionTokenProvider.API_BASE + path).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 20000
                readTimeout = 20000
                doOutput = true
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Content-Type", "application/json")
            }
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val response = stream.bufferedReader().use { it.readText() }
            val json = JSONObject(response)
            if (code !in 200..299) throw IllegalStateException(json.optString("error", "FreePOS payment setup failed."))
            return json
        } finally {
            connection?.disconnect()
        }
    }

    private fun showMessage(message: String) {
        runOnUiThread {
            webView.evaluateJavascript(
                "window.freeposTapToPayStatus && window.freeposTapToPayStatus(" + JSONObject.quote(message) + ");",
                null
            )
        }
    }

    private fun sendResult(success: Boolean, message: String, recorded: Boolean = false) {
        runOnUiThread {
            val result = JSONObject().put("success", success).put("message", message).put("recorded", recorded)
            webView.evaluateJavascript(
                "window.freeposTapToPayResult && window.freeposTapToPayResult($result);",
                null
            )
            if (!success) {
                AlertDialog.Builder(this@MainActivity)
                    .setTitle("FreePOS · Tap to Pay")
                    .setMessage(message)
                    .setPositiveButton("OK", null)
                    .show()
            } else {
                Toast.makeText(this@MainActivity, message, Toast.LENGTH_LONG).show()
            }
        }
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface("FreePOSNative")
            webView.destroy()
        }
        super.onDestroy()
    }

    companion object {
        private const val POS_URL = "https://stripe-device-software-free.lukakrivosic100.workers.dev"
        private const val STRIPE_LOCATION_ID = "tml_Gxz4Sgnk8i3WZ"
    }
}
