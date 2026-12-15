package com.freepos.android

import android.nfc.NfcAdapter
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.button.MaterialButton
import com.google.android.material.textview.MaterialTextView

/**
 * FreePOS Android device pre-check.
 *
 * This checks basic Android/NFC information only. Stripe Tap to Pay eligibility
 * must still be confirmed by the Stripe Terminal SDK on the device.
 */
class MainActivity : AppCompatActivity() {
    private lateinit var deviceStatus: MaterialTextView
    private lateinit var actionButton: MaterialButton

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        deviceStatus = findViewById(R.id.deviceStatus)
        actionButton = findViewById(R.id.actionButton)
        actionButton.text = "Refresh device check"
        actionButton.setOnClickListener { refreshDeviceCheck() }

        refreshDeviceCheck()
    }

    private fun refreshDeviceCheck() {
        val adapter = NfcAdapter.getDefaultAdapter(this)
        val hasNfcFeature = packageManager.hasSystemFeature(android.content.pm.PackageManager.FEATURE_NFC)
        val nfcEnabled = adapter?.isEnabled == true
        val securityPatch = Build.VERSION.SECURITY_PATCH.ifBlank { "Not reported" }
        val manufacturer = Build.MANUFACTURER.orEmpty().replaceFirstChar { it.uppercase() }
        val model = Build.MODEL.orEmpty()
        val androidVersion = Build.VERSION.RELEASE
        val sdk = Build.VERSION.SDK_INT

        val nfcLine = when {
            !hasNfcFeature || adapter == null -> "NFC hardware: Not detected"
            !nfcEnabled -> "NFC hardware: Detected, but NFC is switched off"
            else -> "NFC hardware: Detected and switched on"
        }

        val nextStep = when {
            !hasNfcFeature || adapter == null ->
                "This phone cannot currently be confirmed as suitable for Tap to Pay."
            !nfcEnabled ->
                "Switch NFC on in Android Settings, then refresh this check."
            else ->
                "Basic NFC check passed. Stripe must still approve this device through its Tap to Pay SDK."
        }

        deviceStatus.text = """
            DEVICE CHECK

            Phone: $manufacturer $model
            Android: $androidVersion (API $sdk)
            Security patch: $securityPatch

            $nfcLine

            $nextStep

            Payment collection is not enabled in this preview.
        """.trimIndent()
    }
}
