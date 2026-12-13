package com.freepos.android

import android.Manifest
import android.content.pm.PackageManager
import android.nfc.NfcAdapter
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.textview.MaterialTextView

/**
 * First Android shell for FreePOS.
 *
 * Payment collection is intentionally not enabled in this first scaffold.
 * Before enabling it, initialise Stripe Terminal with a backend-issued
 * connection token, check device eligibility, connect the Tap to Pay reader,
 * and collect/confirm a server-created PaymentIntent.
 */
class MainActivity : AppCompatActivity() {
    private lateinit var deviceStatus: MaterialTextView
    private lateinit var actionButton: MaterialButton

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        deviceStatus = findViewById(R.id.deviceStatus)
        actionButton = findViewById(R.id.actionButton)

        val nfcAvailable = NfcAdapter.getDefaultAdapter(this) != null
        val nfcEnabled = NfcAdapter.getDefaultAdapter(this)?.isEnabled == true

        deviceStatus.text = when {
            !nfcAvailable -> "This phone does not report NFC hardware."
            !nfcEnabled -> "NFC is available but switched off. Enable it in Android Settings."
            else -> "NFC detected and switched on. Stripe device eligibility still needs checking."
        }

        actionButton.setOnClickListener {
            deviceStatus.text =
                "Setup preview only. Stripe account connection and live Tap to Pay are not enabled yet."
        }

        requestLocationPermissionIfNeeded()
    }

    private fun requestLocationPermissionIfNeeded() {
        val permissions = arrayOf(
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.ACCESS_FINE_LOCATION
        )
        val missing = permissions.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toTypedArray(), LOCATION_PERMISSION_REQUEST)
        }
    }

    companion object {
        private const val LOCATION_PERMISSION_REQUEST = 4102
    }
}
