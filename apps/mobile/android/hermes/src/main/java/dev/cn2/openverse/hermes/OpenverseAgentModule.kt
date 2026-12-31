// OPEN-VERSE Mobile Local Agent - React Native Native Module (Kotlin)
// Real implementation: loads libllama-mobile.so, spawns embedded CPython,
// communicates via Unix domain socket JSON-RPC.
// Separated from hermes-agent/ desktop code.

package dev.cn2.openverse.hermes

import android.content.Context
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Promise
import dev.cn2.openverse.hermes.native.PythonEmbedding

class OpenverseAgentModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "OpenverseAgentModule"

    private val embedding = PythonEmbedding(reactContext)
    private var running = false
    private var rpcId = 0

    @ReactMethod
    fun startLocalAgent(modelPath: String, nThreads: Int, contextSize: Int, promise: Promise) {
        try {
            if (!embedding.isExtracted()) {
                promise.reject("AGENT_NOT_EXTRACTED", "Embedded agent assets not extracted. Reinstall the app.")
                return
            }

            val ok = embedding.startAgent(modelPath, nThreads, contextSize)
            running = ok
            if (ok) {
                promise.resolve(mapOf(
                    "running" to true,
                    "pythonReady" to true,
                    "modelLoaded" to true,
                    "message" to "OPEN-VERSE local agent started (embedded CPython + llama.cpp)",
                ))
            } else {
                promise.reject("AGENT_START_FAILED", "Failed to start embedded agent subprocess")
            }
        } catch (e: Exception) {
            running = false
            promise.reject("AGENT_START_FAILED", e.message ?: "Unknown error", e)
        }
    }

    @ReactMethod
    fun stopLocalAgent(promise: Promise) {
        try {
            embedding.stopAgent()
            running = false
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("AGENT_STOP_FAILED", e.message ?: "Unknown error", e)
        }
    }

    @ReactMethod
    fun getAgentStatus(promise: Promise) {
        promise.resolve(mapOf(
            "running" to running,
            "pythonReady" to running,
            "modelLoaded" to running,
            "message" to if (running) "OPEN-VERSE local agent running (embedded)" else "Local agent stopped",
        ))
    }

    @ReactMethod
    fun runAgent(prompt: String, promise: Promise) {
        if (!running) {
            promise.reject("AGENT_NOT_READY", "Local agent is not running")
            return
        }
        try {
            rpcId++
            val response = embedding.sendRpc("complete", mapOf(
                "prompt" to prompt,
                "max_tokens" to 512
            ), rpcId)

            // Parse the text out of the JSON-RPC response
            val text = extractTextFromJsonRpc(response)
            promise.resolve(text)
        } catch (e: Exception) {
            promise.reject("AGENT_RUN_FAILED", e.message ?: "Unknown error", e)
        }
    }

    private fun extractTextFromJsonRpc(json: String): String {
        // Minimal extraction: find "text":"..." value
        val key = "\"text\":\""
        val idx = json.indexOf(key)
        if (idx < 0) return json // fallback: return raw
        val start = idx + key.length
        val end = json.indexOf('"', start)
        return if (end < 0) json.substring(start) else json.substring(start, end)
    }
}
