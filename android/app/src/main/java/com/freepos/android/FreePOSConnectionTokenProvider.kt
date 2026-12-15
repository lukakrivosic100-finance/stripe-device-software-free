package com.freepos.android

import android.content.Context
import com.stripe.stripeterminal.external.callable.ConnectionTokenCallback
import com.stripe.stripeterminal.external.callable.ConnectionTokenProvider
import com.stripe.stripeterminal.external.models.ConnectionTokenException
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class FreePOSConnectionTokenProvider(private val context: Context) : ConnectionTokenProvider {
    override fun fetchConnectionToken(callback: ConnectionTokenCallback) {
        Thread {
            var connection: HttpURLConnection? = null
            try {
                val token = context.getSharedPreferences("freepos", Context.MODE_PRIVATE)
                    .getString("token", null)
                    ?: throw IllegalStateException("Please sign in to FreePOS again.")

                connection = (URL("$API_BASE/terminal/connection-token").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 15000
                    readTimeout = 15000
                    doOutput = true
                    setRequestProperty("Authorization", "Bearer $token")
                    setRequestProperty("Content-Type", "application/json")
                }
                connection.outputStream.use { it.write("{}".toByteArray(Charsets.UTF_8)) }
                val code = connection.responseCode
                val stream = if (code in 200..299) connection.inputStream else connection.errorStream
                val body = stream.bufferedReader().use { it.readText() }
                if (code !in 200..299) {
                    val message = runCatching { JSONObject(body).optString("error") }.getOrNull()
                    throw IllegalStateException(message?.takeIf { it.isNotBlank() } ?: "FreePOS could not create a Stripe connection token.")
                }
                val secret = JSONObject(body).optString("secret")
                if (secret.isBlank()) throw IllegalStateException("Stripe did not return a connection token.")
                callback.onSuccess(secret)
            } catch (error: Exception) {
                context.getSharedPreferences("freepos", Context.MODE_PRIVATE).edit()
                    .putString("last_connection_token_error", error.message ?: "Unknown connection-token error")
                    .apply()
                callback.onFailure(
                    ConnectionTokenException(
                        error.message ?: "Unable to fetch a Stripe connection token.",
                        error
                    )
                )
            } finally {
                connection?.disconnect()
            }
        }.start()
    }

    companion object {
        const val API_BASE = "https://freepos-api.lukakrivos100.workers.dev"
    }
}
