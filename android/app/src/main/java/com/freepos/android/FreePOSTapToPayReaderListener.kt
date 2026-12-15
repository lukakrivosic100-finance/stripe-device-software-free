package com.freepos.android

import android.util.Log
import com.stripe.stripeterminal.external.callable.Cancelable
import com.stripe.stripeterminal.external.callable.MobileReaderListener
import com.stripe.stripeterminal.external.callable.TapToPayReaderListener
import com.stripe.stripeterminal.external.models.DisconnectReason
import com.stripe.stripeterminal.external.models.Reader
import com.stripe.stripeterminal.external.models.ReaderDisplayMessage
import com.stripe.stripeterminal.external.models.ReaderInputOptions
import com.stripe.stripeterminal.external.models.ReaderSoftwareUpdate
import com.stripe.stripeterminal.external.models.TerminalException

object FreePOSTapToPayReaderListener : MobileReaderListener, TapToPayReaderListener {
    override fun onStartInstallingUpdate(update: ReaderSoftwareUpdate, cancelable: Cancelable?) {
        Log.i("FreePOS", "Tap to Pay reader update started")
    }

    override fun onReportReaderSoftwareUpdateProgress(progress: Float) {
        Log.i("FreePOS", "Tap to Pay reader update: ${(progress * 100).toInt()}%")
    }

    override fun onFinishInstallingUpdate(update: ReaderSoftwareUpdate?, e: TerminalException?) {
        if (e != null) Log.e("FreePOS", "Tap to Pay reader update failed", e)
    }

    override fun onRequestReaderInput(options: ReaderInputOptions) {
        Log.i("FreePOS", "Tap to Pay reader input: $options")
    }

    override fun onRequestReaderDisplayMessage(message: ReaderDisplayMessage) {
        Log.i("FreePOS", "Tap to Pay reader message: $message")
    }

    override fun onReaderReconnectStarted(reader: Reader, cancelReconnect: Cancelable, reason: DisconnectReason) {
        Log.i("FreePOS", "Tap to Pay reconnect started")
    }

    override fun onReaderReconnectSucceeded(reader: Reader) {
        Log.i("FreePOS", "Tap to Pay reconnect succeeded")
    }

    override fun onReaderReconnectFailed(reader: Reader) {
        Log.w("FreePOS", "Tap to Pay reconnect failed")
    }

    override fun onDisconnect(reason: DisconnectReason) {
        Log.w("FreePOS", "Tap to Pay disconnected: $reason")
    }
}
