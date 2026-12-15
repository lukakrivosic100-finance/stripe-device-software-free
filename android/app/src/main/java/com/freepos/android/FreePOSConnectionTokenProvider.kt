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
                prefs.edit().putString("last_connection_token_error", "Stage 1: preparing connection-token request.").commit()
                val token = prefs.getString("token", null)
                    ?: throw IllegalStateException("Please sign in to FreePOS again.")

                prefs.edit().putString("last_connection_token_error", "Stage 2: opening HTTPS connection to Cloudflare.").commit()
                connection = (URL("$API_BASE/terminal/connection-token").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 5000
                    readTimeout = 5000
                    doOutput = true
                    setRequestProperty("Authorization", "Bearer $token")
                    setRequestProperty("Content-Type", "application/json")
                }
                prefs.edit().putString("last_connection_token_error", "Stage 3: sending request to Cloudflare.").commit()
                connection.outputStream.use { it.write("{}".toByteArray(Charsets.UTF_8)) }
                prefs.edit().putString("last_connection_token_error", "Stage 4: waiting for Cloudflare HTTP response.").commit()
                val code = connection.responseCode
                val stream = if (code in 200..299) connection.inputStream else connection.errorStream
                val body = stream.bufferedReader().use { it.readText() }
                prefs.edit().putString("last_connection_token_error", "Stage 5: Cloudflare responded with HTTP $code.").commit()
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
