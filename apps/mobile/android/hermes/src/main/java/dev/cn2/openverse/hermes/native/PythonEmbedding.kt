// OPEN-VERSE Mobile - Python Embedding Helper (Kotlin)
// Embeds CPython into the Android app and launches openverse_agent.py as a subprocess.
// Communicates via Unix domain socket.

package dev.cn2.openverse.hermes.native

import android.content.Context
import android.net.LocalSocket
import android.net.LocalSocketAddress
import java.io.File
import java.io.OutputStream

class PythonEmbedding(private val context: Context) {

    private val filesDir: File = context.filesDir
    private val agentHome: File = File(filesDir, "openverse-agent")
    private val socketPath: String = File(agentHome, "openverse-agent.sock").absolutePath
    private val pythonLib: String = File(agentHome, "libllama-mobile.so").absolutePath
    private val agentScript: String = File(agentHome, "openverse_agent.py").absolutePath

    private var process: Process? = null
    private var socket: LocalSocket? = null
    private var socketOut: OutputStream? = null

    fun isExtracted(): Boolean {
        return File(agentScript).exists() && File(pythonLib).exists()
    }

    fun extractAssets(): Boolean {
        return try {
            agentHome.mkdirs()
            // In a real build, these assets are bundled in src/main/assets/hermes-agent/
            // and copied here at first launch. This scaffold checks for them.
            val script = File(agentHome, "openverse_agent.py")
            if (!script.exists()) {
                // Placeholder: asset extraction happens in the Gradle build step
                return false
            }
            true
        } catch (e: Exception) {
            false
        }
    }

    fun startAgent(modelPath: String, nThreads: Int, nCtx: Int): Boolean {
        return try {
            if (!isExtracted()) return false

            val pb = ProcessBuilder(
                "python3",
                agentScript,
                "--model", modelPath,
                "--threads", nThreads.toString(),
                "--ctx", nCtx.toString(),
                "--lib", pythonLib
            )
            pb.directory(agentHome)
            pb.redirectErrorStream(true)
            process = pb.start()

            // Wait for socket to appear
            for (i in 1..50) {
                Thread.sleep(100)
                if (File(socketPath).exists()) break
            }

            connectSocket()
            return true
        } catch (e: Exception) {
            e.printStackTrace()
            false
        }
    }

    private fun connectSocket() {
        val local = LocalSocket()
        local.connect(LocalSocketAddress(socketPath, LocalSocketAddress.Namespace.FILESYSTEM))
        socket = local
        socketOut = local.outputStream
    }

    fun sendRpc(method: String, params: Map<String, Any?>, id: Int): String {
        return try {
            val request = mapOf(
                "jsonrpc" to "2.0",
                "id" to id,
                "method" to method,
                "params" to params
            )
            val line = (jsonEncode(request) + "\n").toByteArray(Charsets.UTF_8)
            socketOut?.write(line)
            socketOut?.flush()

            // Read one line response
            val input = java.io.BufferedReader(
                java.io.InputStreamReader(socket!!.inputStream, Charsets.UTF_8)
            )
            input.readLine() ?: ""
        } catch (e: Exception) {
            e.printStackTrace()
            ""
        }
    }

    fun stopAgent() {
        try {
            socketOut?.write("{\"jsonrpc\":\"2.0\",\"id\":0,\"method\":\"shutdown\"}\n".toByteArray(Charsets.UTF_8))
            socketOut?.flush()
        } catch (_: Exception) { }
        try { socket?.close() } catch (_: Exception) { }
        try { process?.destroyForcibly() } catch (_: Exception) { }
        process = null
        socket = null
        socketOut = null
    }

    companion object {
        private fun jsonEncode(map: Map<String, Any?>): String {
            // Minimal JSON encoder (no Gson dependency in this scaffold)
            return map.entries.joinToString(",") { "\"${it.key}\":${encodeValue(it.value)}" }.let { "{$it}" }
        }

        private fun encodeValue(v: Any?): String = when (v) {
            null -> "null"
            is String -> "\"${v.replace("\\", "\\\\").replace("\"", "\\\"")}\""
            is Int, is Long, is Double, is Boolean -> v.toString()
            else -> "\"$v\""
        }
    }
}
