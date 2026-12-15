package com.freepos.android

import android.util.Log
import com.stripe.stripeterminal.external.callable.TerminalListener
import com.stripe.stripeterminal.external.models.ConnectionStatus
import com.stripe.stripeterminal.external.models.PaymentStatus

object FreePOSTerminalListener : TerminalListener {
    override fun onConnectionStatusChange(status: ConnectionStatus) {
        Log.i("FreePOS", "Stripe Terminal connection: $status")
    }

    override fun onPaymentStatusChange(status: PaymentStatus) {
        Log.i("FreePOS", "Stripe Terminal payment status: $status")
    }
}
