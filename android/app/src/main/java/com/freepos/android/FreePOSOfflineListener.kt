package com.freepos.android

import com.stripe.stripeterminal.external.callable.OfflineListener
import com.stripe.stripeterminal.external.models.OfflineStatus
import com.stripe.stripeterminal.external.models.PaymentIntent
import com.stripe.stripeterminal.external.models.TerminalException

object FreePOSOfflineListener : OfflineListener {
    override fun onOfflineStatusChange(offlineStatus: OfflineStatus) {
        // Offline payments are not enabled in this initial Tap to Pay connection build.
    }

    override fun onForwardingFailure(e: TerminalException) {
        // Offline payment forwarding is not enabled in this initial build.
    }

    override fun onPaymentIntentForwarded(paymentIntent: PaymentIntent, e: TerminalException?) {
        // Offline payment forwarding is not enabled in this initial build.
    }
}
