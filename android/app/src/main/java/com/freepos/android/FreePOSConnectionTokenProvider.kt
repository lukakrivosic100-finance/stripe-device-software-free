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
                val prefs = context.getSharedPreferences("freepos", Context.MODE_PRIVATE)
                prefs.edit().putString("last_connection_token_error", "Request started; waiting for backend response.").commit()
                val token = prefs.getString("token", null)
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
                prefs.edit().putString("last_connection_token_error", "Backend responded with HTTP $code.").commit()
                if (code !in 200..299) {
                    val message = runCatching { JSONObject(body).optString("error") }.getOrNull()
                    throw IllegalStateException(message?.takeIf { it.isNotBlank() } ?: "FreePOS could not create a Stripe connection token.")
                }
                val secret = JSONObject(body).optString("secret")
                if (secret.isBlank()) throw IllegalStateException("Stripe did not return a connection token.")
                prefs.edit().remove("last_connection_token_error").commit()
                callback.onSuccess(secret)
            } catch (error: Exception) {
                context.getSharedPreferences("freepos", Context.MODE_PRIVATE).edit()
                    .putString("last_connection_token_error", "${error.javaClass.simpleName}: ${error.message ?: "Unknown connection-token error"}")
                    .commit()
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
        const val API_BASE = "https://freepos-api.lukakrivosic100.workers.dev"
    }
}
