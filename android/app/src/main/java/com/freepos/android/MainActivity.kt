package com.freepos.android

import android.Manifest
import android.app.AlertDialog
import android.content.Context
import android.content.pm.PackageManager
import android.nfc.NfcAdapter
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.widget.EditText
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButton
import com.google.android.material.textview.MaterialTextView
import com.stripe.stripeterminal.Terminal
import com.stripe.stripeterminal.external.OfflineMode
import com.stripe.stripeterminal.external.callable.Cancelable
import com.stripe.stripeterminal.external.callable.MobileReaderListener
import com.stripe.stripeterminal.external.callable.TapToPayReaderListener
import com.stripe.stripeterminal.external.models.ConnectionConfiguration
import com.stripe.stripeterminal.external.models.DisconnectReason
import com.stripe.stripeterminal.external.models.DiscoveryConfiguration
import com.stripe.stripeterminal.external.models.LocaleConfig
import com.stripe.stripeterminal.external.models.Reader
import com.stripe.stripeterminal.external.models.ReaderDisplayMessage
import com.stripe.stripeterminal.external.models.ReaderInputOptions
import com.stripe.stripeterminal.external.models.ReaderSoftwareUpdate
import com.stripe.stripeterminal.external.models.TapUseCase
import com.stripe.stripeterminal.external.models.TerminalException
import com.stripe.stripeterminal.ktx.connectReader
import com.stripe.stripeterminal.ktx.discoverReaders
import com.stripe.stripeterminal.log.LogLevel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : AppCompatActivity(), MobileReaderListener, TapToPayReaderListener {
    private lateinit var deviceStatus: MaterialTextView
    private lateinit var actionButton: MaterialButton
    private var terminalInitialized = false

    private val locationPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) discoverAndConnect()
        else showStatus("Location permission is needed by Stripe Terminal to verify the reader location.")
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        deviceStatus = findViewById(R.id.deviceStatus)
        actionButton = findViewById(R.id.actionButton)
        actionButton.text = "Sign in and connect Tap to Pay"
        actionButton.setOnClickListener { signInAndConnect() }
        refreshDeviceCheck()
    }

    private fun refreshDeviceCheck() {
        val adapter = NfcAdapter.getDefaultAdapter(this)
        val hasNfc = packageManager.hasSystemFeature(PackageManager.FEATURE_NFC) && adapter != null
        val nfcEnabled = adapter?.isEnabled == true
        val patch = Build.VERSION.SECURITY_PATCH.ifBlank { "Not reported" }
        val phone = "${Build.MANUFACTURER} ${Build.MODEL}"
        showStatus(
            "DEVICE CHECK\n\nPhone: $phone\nAndroid: ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})\nSecurity patch: $patch\n\n" +
                when {
                    !hasNfc -> "NFC hardware: Not detected. This phone cannot use Tap to Pay."
                    !nfcEnabled -> "NFC hardware: Detected but switched off. Turn NFC on in Settings."
                    else -> "NFC hardware: Detected and switched on. Stripe still needs to validate this phone."
                }
        )
    }

    private fun signInAndConnect() {
        val prefs = getSharedPreferences("freepos", Context.MODE_PRIVATE)
        if (!prefs.getString("token", null).isNullOrBlank()) {
            initializeTerminalAndConnect()
            return
        }

        val passwordInput = EditText(this).apply {
            hint = "FreePOS owner password"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        AlertDialog.Builder(this)
            .setTitle("Sign in to FreePOS")
            .setMessage("Use the owner password configured for your FreePOS account.")
            .setView(passwordInput)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Sign in") { _, _ ->
                val password = passwordInput.text.toString()
                if (password.isBlank()) {
                    showStatus("Enter your FreePOS owner password to continue.")
                } else {
                    lifecycleScope.launch {
                        setBusy(true)
                        try {
                            val token = withContext(Dispatchers.IO) { login(password) }
                            prefs.edit().putString("token", token).apply()
                            initializeTerminalAndConnect()
                        } catch (error: Exception) {
                            showStatus("Sign-in failed: ${error.message ?: "Please try again."}")
                        } finally {
                            setBusy(false)
                        }
                    }
                }
            }
            .show()
    }

    private fun login(password: String): String {
        var connection: HttpURLConnection? = null
        try {
            connection = (URL("${FreePOSConnectionTokenProvider.API_BASE}/auth/login").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 15000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }
            val body = JSONObject().put("password", password).toString()
            connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val response = stream.bufferedReader().use { it.readText() }
            if (code !in 200..299) {
                throw IllegalStateException(JSONObject(response).optString("error", "FreePOS sign-in failed."))
            }
            return JSONObject(response).optString("token").takeIf { it.isNotBlank() }
                ?: throw IllegalStateException("FreePOS did not return a sign-in token.")
        } finally {
            connection?.disconnect()
        }
    }

    @OptIn(OfflineMode::class)
    private fun initializeTerminalAndConnect() {
        try {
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
            terminalInitialized = true
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
            ) {
                discoverAndConnect()
            } else {
                locationPermission.launch(Manifest.permission.ACCESS_COARSE_LOCATION)
            }
        } catch (error: TerminalException) {
            showStatus("Stripe Terminal could not start: ${error.errorMessage}")
        } catch (error: Exception) {
            showStatus("Setup error: ${error.message}")
        }
    }

    private fun discoverAndConnect() {
        if (!terminalInitialized) return
        lifecycleScope.launch {
            setBusy(true)
            showStatus("Connecting to Stripe… Looking for Tap to Pay on this phone.")
            try {
                val readers = Terminal.getInstance().discoverReaders(
                    DiscoveryConfiguration.TapToPayDiscoveryConfiguration(isSimulated = false)
                ).first { it.isNotEmpty() }

                val reader = readers.first()
                showStatus("Tap to Pay found. Connecting securely…")
                val configuration = ConnectionConfiguration.TapToPayConnectionConfiguration(
                    useCase = TapUseCase.Pay(STRIPE_LOCATION_ID),
                    autoReconnectOnUnexpectedDisconnect = true,
                    tapToPayReaderListener = this@MainActivity
                )
                Terminal.getInstance().connectReader(reader, configuration)
                showStatus("Tap to Pay reader connected. Stripe has accepted the reader connection. Payment collection still needs the FreePOS basket-to-payment step before taking customer payments.")
                actionButton.text = "Reconnect Tap to Pay"
            } catch (error: Exception) {
                showStatus("Tap to Pay connection failed: ${error.message ?: error.javaClass.simpleName}")
                actionButton.text = "Try Tap to Pay again"
            } finally {
                setBusy(false)
            }
        }
    }

    override fun onStartInstallingUpdate(update: ReaderSoftwareUpdate, cancelable: Cancelable?) {
        runOnUiThread { showStatus("Stripe is preparing the Tap to Pay reader…") }
    }

    override fun onReportReaderSoftwareUpdateProgress(progress: Float) {
        runOnUiThread { showStatus("Preparing Tap to Pay: ${(progress * 100).toInt()}%") }
    }

    override fun onFinishInstallingUpdate(update: ReaderSoftwareUpdate?, e: TerminalException?) {
        runOnUiThread {
            if (e != null) showStatus("Reader setup failed: ${e.errorMessage}")
        }
    }

    override fun onRequestReaderInput(options: ReaderInputOptions) {
        runOnUiThread { showStatus("Tap to Pay is waiting for the customer's card or phone.") }
    }

    override fun onRequestReaderDisplayMessage(message: ReaderDisplayMessage) {
        runOnUiThread { showStatus("Tap to Pay: $message") }
    }

    override fun onReaderReconnectStarted(reader: Reader, cancelReconnect: Cancelable, reason: DisconnectReason) {
        runOnUiThread { showStatus("Tap to Pay is reconnecting…") }
    }

    override fun onReaderReconnectSucceeded(reader: Reader) {
        runOnUiThread { showStatus("Tap to Pay is connected and ready for the next setup step.") }
    }

    override fun onReaderReconnectFailed(reader: Reader) {
        runOnUiThread { showStatus("Tap to Pay disconnected. Press reconnect to try again.") }
    }

    override fun onDisconnect(reason: DisconnectReason) {
        runOnUiThread { showStatus("Tap to Pay disconnected: $reason") }
    }

    private fun showStatus(message: String) {
        if (::deviceStatus.isInitialized) deviceStatus.text = message
    }

    private fun setBusy(busy: Boolean) {
        if (::actionButton.isInitialized) actionButton.isEnabled = !busy
    }

    companion object {
        // Location ID supplied for the current FreePOS Stripe account.
        private const val STRIPE_LOCATION_ID = "tml_Gxz4Sgnk8i3WZ"
    }
}
